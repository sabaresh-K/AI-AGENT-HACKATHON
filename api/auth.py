"""
Authentication & Farmer Profile Module: api/auth.py
PBKDF2 salted password hashing + SQLite WAL session management.
"""

import hashlib
import json
import secrets
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

from config.config import DB_PATH
from etl.clean import get_connection

SALT_BYTES = 16
HASH_ITERATIONS = 100000
TOKEN_VALIDITY_DAYS = 30


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    phone: str = Field(..., min_length=10, max_length=15)
    password: str = Field(..., min_length=4, max_length=50)
    district: str = Field(default="Madurai")
    preferred_mandi: str = Field(default="Madurai")
    preferred_crops: List[str] = Field(default=["Tomato"])
    notification_channel: str = Field(default="web")


class LoginRequest(BaseModel):
    phone: str = Field(..., min_length=10, max_length=15)
    password: str = Field(..., min_length=4, max_length=50)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    district: Optional[str] = None
    preferred_mandi: Optional[str] = None
    preferred_crops: Optional[List[str]] = None
    notification_channel: Optional[str] = None
    alert_active: Optional[bool] = None


def hash_password(password: str, salt: Optional[str] = None) -> tuple[str, str]:
    if not salt:
        salt = secrets.token_hex(SALT_BYTES)
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), HASH_ITERATIONS)
    return key.hex(), salt


def verify_password(password: str, salt: str, expected_hash: str) -> bool:
    computed_hash, _ = hash_password(password, salt)
    return secrets.compare_digest(computed_hash, expected_hash)


def clean_phone(phone_str: str) -> str:
    digits = "".join(c for c in phone_str if c.isdigit())
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    return digits


def init_auth_tables(db_path=DB_PATH) -> None:
    conn = get_connection(db_path)
    cursor = conn.cursor()
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        phone TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        district TEXT NOT NULL,
        preferred_mandi TEXT NOT NULL,
        preferred_crops TEXT NOT NULL,
        notification_channel TEXT DEFAULT 'web',
        alert_active INTEGER DEFAULT 1,
        created_at TEXT NOT NULL,
        last_login TEXT
    );
    """)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS user_sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        phone TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    """)
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_sessions_token ON user_sessions(token);")
    conn.commit()
    conn.close()


def register_user(req: RegisterRequest, db_path=DB_PATH) -> Dict[str, Any]:
    phone = clean_phone(req.phone)
    if len(phone) != 10:
        raise ValueError("Invalid phone number. Must be a valid 10-digit mobile number.")

    conn = get_connection(db_path)
    cursor = conn.cursor()
    if cursor.execute("SELECT id FROM users WHERE phone = ?;", (phone,)).fetchone():
        conn.close()
        raise ValueError("Mobile number is already registered. Please log in.")

    pwd_hash, salt = hash_password(req.password)
    now = datetime.now().isoformat()
    crops = req.preferred_crops if req.preferred_crops else ["Tomato"]
    cursor.execute(
        """
        INSERT INTO users (full_name, phone, password_hash, salt, district, preferred_mandi, preferred_crops, notification_channel, alert_active, created_at, last_login)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?);
        """,
        (req.full_name.strip(), phone, pwd_hash, salt, req.district.strip(), req.preferred_mandi.strip(), json.dumps(crops), req.notification_channel, now, now),
    )
    user_id = cursor.lastrowid
    token = secrets.token_hex(32)
    expires_at = (datetime.now() + timedelta(days=TOKEN_VALIDITY_DAYS)).isoformat()
    cursor.execute(
        "INSERT INTO user_sessions (token, user_id, phone, created_at, expires_at) VALUES (?, ?, ?, ?, ?);",
        (token, user_id, phone, now, expires_at),
    )
    conn.commit()
    conn.close()
    return {
        "success": True,
        "token": token,
        "user": {
            "id": user_id, "full_name": req.full_name.strip(), "phone": phone,
            "district": req.district.strip(), "preferred_mandi": req.preferred_mandi.strip(),
            "preferred_crops": crops, "notification_channel": req.notification_channel, "alert_active": True,
        },
    }


def login_user(req: LoginRequest, db_path=DB_PATH) -> Dict[str, Any]:
    phone = clean_phone(req.phone)
    conn = get_connection(db_path)
    cursor = conn.cursor()
    row = cursor.execute("SELECT * FROM users WHERE phone = ?;", (phone,)).fetchone()
    if not row:
        conn.close()
        raise ValueError("Mobile number not found. Please register first.")
    user = dict(row)
    if not verify_password(req.password, user["salt"], user["password_hash"]):
        conn.close()
        raise ValueError("Incorrect password or PIN.")

    now = datetime.now().isoformat()
    cursor.execute("UPDATE users SET last_login = ? WHERE id = ?;", (now, user["id"]))
    token = secrets.token_hex(32)
    expires_at = (datetime.now() + timedelta(days=TOKEN_VALIDITY_DAYS)).isoformat()
    cursor.execute(
        "INSERT INTO user_sessions (token, user_id, phone, created_at, expires_at) VALUES (?, ?, ?, ?, ?);",
        (token, user["id"], phone, now, expires_at),
    )
    conn.commit()
    conn.close()
    try:
        crops = json.loads(user["preferred_crops"])
    except Exception:
        crops = [user["preferred_crops"]]

    return {
        "success": True,
        "token": token,
        "user": {
            "id": user["id"], "full_name": user["full_name"], "phone": user["phone"],
            "district": user["district"], "preferred_mandi": user["preferred_mandi"],
            "preferred_crops": crops, "notification_channel": user["notification_channel"],
            "alert_active": bool(user["alert_active"]), "last_login": now,
        },
    }


def get_user_by_token(token: str, db_path=DB_PATH) -> Optional[Dict[str, Any]]:
    if not token:
        return None
    conn = get_connection(db_path)
    now = datetime.now().isoformat()
    row = conn.execute(
        """
        SELECT s.user_id, s.expires_at, u.*
        FROM user_sessions s JOIN users u ON s.user_id = u.id
        WHERE s.token = ? AND s.expires_at > ?;
        """,
        (token, now),
    ).fetchone()
    conn.close()
    if not row:
        return None
    user = dict(row)
    try:
        crops = json.loads(user["preferred_crops"])
    except Exception:
        crops = [user["preferred_crops"]]
    return {
        "id": user["id"], "full_name": user["full_name"], "phone": user["phone"],
        "district": user["district"], "preferred_mandi": user["preferred_mandi"],
        "preferred_crops": crops, "notification_channel": user["notification_channel"],
        "alert_active": bool(user["alert_active"]),
    }


def logout_user(token: str, db_path=DB_PATH) -> bool:
    if not token:
        return True
    conn = get_connection(db_path)
    conn.execute("DELETE FROM user_sessions WHERE token = ?;", (token,))
    conn.commit()
    conn.close()
    return True


def update_user_profile(user_id: int, req: ProfileUpdateRequest, db_path=DB_PATH) -> Dict[str, Any]:
    conn = get_connection(db_path)
    cursor = conn.cursor()
    if not cursor.execute("SELECT id FROM users WHERE id = ?;", (user_id,)).fetchone():
        conn.close()
        raise ValueError("User not found.")

    updates, params = [], []
    if req.full_name is not None:
        updates.append("full_name = ?")
        params.append(req.full_name.strip())
    if req.district is not None:
        updates.append("district = ?")
        params.append(req.district.strip())
    if req.preferred_mandi is not None:
        updates.append("preferred_mandi = ?")
        params.append(req.preferred_mandi.strip())
    if req.preferred_crops is not None:
        updates.append("preferred_crops = ?")
        params.append(json.dumps(req.preferred_crops))
    if req.notification_channel is not None:
        updates.append("notification_channel = ?")
        params.append(req.notification_channel)
    if req.alert_active is not None:
        updates.append("alert_active = ?")
        params.append(1 if req.alert_active else 0)

    if updates:
        params.append(user_id)
        cursor.execute(f"UPDATE users SET {', '.join(updates)} WHERE id = ?;", tuple(params))
        conn.commit()

    updated = dict(cursor.execute("SELECT * FROM users WHERE id = ?;", (user_id,)).fetchone())
    conn.close()
    try:
        crops = json.loads(updated["preferred_crops"])
    except Exception:
        crops = [updated["preferred_crops"]]
    return {
        "id": updated["id"], "full_name": updated["full_name"], "phone": updated["phone"],
        "district": updated["district"], "preferred_mandi": updated["preferred_mandi"],
        "preferred_crops": crops, "notification_channel": updated["notification_channel"],
        "alert_active": bool(updated["alert_active"]),
    }
