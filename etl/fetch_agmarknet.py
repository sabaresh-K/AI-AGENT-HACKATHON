"""
ETL Ingestion Module: etl/fetch_agmarknet.py
Fetches daily commodity price data from the data.gov.in Agmarknet API resource
using AGMARKNET_API_KEY from environment variables.
"""

import json
import logging
import time
from datetime import datetime
from typing import Dict, List, Any, Optional

import requests

from config.config import (
    AGMARKNET_BASE_URL,
    AGMARKNET_API_KEY,
    STATE_FILTER,
    RAW_DATA_DIR,
)

logger = logging.getLogger(__name__)


class AgmarknetFetcher:
    def __init__(self, api_key: Optional[str] = None):
        self.api_key = (api_key if api_key is not None else AGMARKNET_API_KEY).strip()
        self.base_url = AGMARKNET_BASE_URL
        self.state_filter = STATE_FILTER

    def fetch_records(self, limit: int = 500, max_pages: int = 10) -> List[Dict[str, Any]]:
        """Fetch records from data.gov.in API with pagination and graceful error handling."""
        if not self.api_key:
            logger.info("AGMARKNET_API_KEY not configured in .env; skipping live Agmarknet fetch.")
            return []

        all_records: List[Dict[str, Any]] = []
        offset = 0

        for page in range(max_pages):
            params = {
                "api-key": self.api_key,
                "format": "json",
                "offset": offset,
                "limit": limit,
                "filters[state]": self.state_filter,
            }
            logger.info(f"Fetching Agmarknet page {page + 1} (offset={offset}, limit={limit})...")

            response = None
            for attempt in range(2):
                try:
                    response = requests.get(self.base_url, params=params, timeout=8)
                    if response.status_code == 429:
                        time.sleep(2)
                        continue
                    if response.status_code == 200:
                        break
                except (requests.exceptions.Timeout, requests.exceptions.ConnectionError) as req_err:
                    logger.warning(f"Agmarknet attempt {attempt + 1} failed: {req_err}")
                    time.sleep(1)

            if not response or response.status_code != 200:
                logger.warning(
                    f"Agmarknet fetch stopped on page {page + 1}. "
                    f"Status: {response.status_code if response else 'No Response'}"
                )
                break

            try:
                data = response.json()
                records = data.get("records", [])
                if not records:
                    break
                all_records.extend(records)
                total_records = data.get("total", len(all_records))
                if offset + len(records) >= total_records:
                    break
                offset += limit
                time.sleep(0.3)
            except (requests.exceptions.RequestException, json.JSONDecodeError) as e:
                logger.error(f"Error parsing Agmarknet response: {e}")
                break

        if all_records:
            self._save_raw_json(all_records)
        return all_records

    def _save_raw_json(self, records: List[Dict[str, Any]]) -> str:
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = RAW_DATA_DIR / f"agmarknet_raw_{timestamp}.json"
        try:
            with open(filename, "w", encoding="utf-8") as f:
                json.dump(records, f, indent=2, ensure_ascii=False)
            return str(filename)
        except Exception as e:
            logger.error(f"Error saving raw JSON file: {e}")
            return ""
