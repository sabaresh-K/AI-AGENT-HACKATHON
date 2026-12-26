"""
Advisory Services Module: advisory/services.py
Provides crop recommendation, Tamil Nadu & Central agricultural subsidies,
weather forecast (OpenWeatherMap + Open-Meteo fallback), and fertilizer label OCR.
"""

import base64
import json
import re
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
import httpx

from config.config import OPENWEATHER_API_KEY, GROQ_API_KEY, LLM_VISION_MODEL

DAYS_TA = ["திங்கள்", "செவ்வாய்", "புதன்", "வியாழன்", "வெள்ளி", "சனி", "ஞாயிறு"]
DAYS_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

SEASON_EN_MAP = {
    "ஆடி/தை": "Aadi / Thai", "மார்கழி": "Margazhi (Winter)", "ஆடி": "Aadi (Kharif)",
    "வைகாசி": "Vaikasi (Summer)", "சித்திரை": "Chithirai (Spring)", "ஐப்பசி": "Aippasi (Rabi)",
    "வருடம் முழுவதும்": "Year-round",
}

SOIL_EN_MAP = {
    "களிமண்": "Clay Soil", "செம்மண்": "Red Loam Soil", "கருப்பு மண்": "Black Cotton Soil",
    "மணல் மண்": "Sandy Loam Soil", "கரிசல் மண்": "Black / Clay Loam",
}

DESC_TA_MAP = {
    "clear sky": "தெளிவான வானம்", "mainly clear": "பெரும்பாலும் தெளிவானது",
    "partly cloudy": "பகுதி மேகமூட்டம்", "overcast": "மேகமூட்டம்", "fog": "மூடுபனி",
    "light drizzle": "லேசான தூறல்", "moderate drizzle": "மிதமான தூறல்",
    "light rain": "லேசான மழை", "moderate rain": "மிதமான மழை", "heavy rain": "கனமழை",
    "rain showers": "மழைத் தூறல்", "thunderstorm": "இடியுடன் மழை", "clear": "தெளிவான வானம்",
}

WEATHER_ICONS = {
    "clear sky": "☀️", "few clouds": "🌤️", "scattered clouds": "⛅",
    "broken clouds": "🌥️", "overcast clouds": "☁️", "light rain": "🌧️",
    "moderate rain": "🌧️", "heavy intensity rain": "🌧️", "shower rain": "🌦️",
    "drizzle": "🌦️", "thunderstorm": "⛈️", "mist": "🌫️", "fog": "🌫️", "rain": "🌧️",
}

WMO_WEATHER_MAP = {
    0: ("Clear sky", "☀️"),
    1: ("Mainly clear", "🌤️"),
    2: ("Partly cloudy", "⛅"),
    3: ("Overcast", "☁️"),
    45: ("Fog", "🌫️"),
    48: ("Rime fog", "🌫️"),
    51: ("Light drizzle", "🌦️"),
    53: ("Moderate drizzle", "🌦️"),
    55: ("Dense drizzle", "🌧️"),
    61: ("Light rain", "🌧️"),
    63: ("Moderate rain", "🌧️"),
    65: ("Heavy rain", "🌧️"),
    80: ("Rain showers", "🌦️"),
    81: ("Moderate showers", "🌧️"),
    95: ("Thunderstorm", "⛈️"),
}


def _get_weather_icon(desc: str) -> str:
    dl = desc.lower()
    for k, v in WEATHER_ICONS.items():
        if k in dl:
            return v
    return "🌡️"


CROP_DATA: List[Dict[str, Any]] = [
    {"crop": "rice", "tamil": "நெல்", "N": 80, "P": 40, "K": 40, "temp": 25, "hum": 82, "ph": 6.5, "rain": 200, "season": "ஆடி/தை", "soil": "களிமண்"},
    {"crop": "wheat", "tamil": "கோதுமை", "N": 100, "P": 50, "K": 50, "temp": 20, "hum": 65, "ph": 6.5, "rain": 75, "season": "மார்கழி", "soil": "செம்மண்"},
    {"crop": "maize", "tamil": "மக்காச்சோளம்", "N": 90, "P": 45, "K": 45, "temp": 22, "hum": 70, "ph": 6.2, "rain": 80, "season": "ஆடி", "soil": "செம்மண்"},
    {"crop": "cotton", "tamil": "பருத்தி", "N": 120, "P": 60, "K": 60, "temp": 28, "hum": 65, "ph": 7.0, "rain": 85, "season": "வைகாசி", "soil": "கருப்பு மண்"},
    {"crop": "sugarcane", "tamil": "கரும்பு", "N": 200, "P": 60, "K": 80, "temp": 27, "hum": 80, "ph": 6.5, "rain": 150, "season": "சித்திரை", "soil": "களிமண்"},
    {"crop": "groundnut", "tamil": "வேர்க்கடலை", "N": 25, "P": 50, "K": 30, "temp": 28, "hum": 60, "ph": 6.2, "rain": 60, "season": "ஆடி", "soil": "மணல் மண்"},
    {"crop": "soybean", "tamil": "சோயாபீன்", "N": 20, "P": 60, "K": 40, "temp": 24, "hum": 70, "ph": 6.5, "rain": 100, "season": "ஆடி", "soil": "செம்மண்"},
    {"crop": "tomato", "tamil": "தக்காளி", "N": 80, "P": 40, "K": 60, "temp": 24, "hum": 70, "ph": 6.2, "rain": 70, "season": "ஐப்பசி", "soil": "கரிசல் மண்"},
    {"crop": "onion", "tamil": "வெங்காயம்", "N": 80, "P": 46, "K": 50, "temp": 20, "hum": 65, "ph": 6.5, "rain": 50, "season": "மார்கழி", "soil": "செம்மண்"},
    {"crop": "banana", "tamil": "வாழை", "N": 100, "P": 75, "K": 300, "temp": 27, "hum": 80, "ph": 6.5, "rain": 120, "season": "சித்திரை", "soil": "களிமண்"},
    {"crop": "mango", "tamil": "மாமரம்", "N": 100, "P": 50, "K": 75, "temp": 27, "hum": 60, "ph": 6.0, "rain": 100, "season": "சித்திரை", "soil": "செம்மண்"},
    {"crop": "coconut", "tamil": "தென்னை", "N": 100, "P": 40, "K": 200, "temp": 27, "hum": 80, "ph": 6.5, "rain": 150, "season": "வருடம் முழுவதும்", "soil": "மணல் மண்"},
    {"crop": "turmeric", "tamil": "மஞ்சள்", "N": 60, "P": 50, "K": 120, "temp": 25, "hum": 80, "ph": 6.0, "rain": 150, "season": "ஆடி", "soil": "கரிசல் மண்"},
    {"crop": "chilli", "tamil": "மிளகாய்", "N": 100, "P": 50, "K": 50, "temp": 25, "hum": 70, "ph": 6.5, "rain": 80, "season": "ஐப்பசி", "soil": "செம்மண்"},
    {"crop": "brinjal", "tamil": "கத்தரிக்காய்", "N": 100, "P": 50, "K": 50, "temp": 25, "hum": 70, "ph": 6.5, "rain": 75, "season": "ஐப்பசி", "soil": "செம்மண்"},
    {"crop": "ragi", "tamil": "ராகி", "N": 40, "P": 20, "K": 20, "temp": 24, "hum": 60, "ph": 6.5, "rain": 70, "season": "ஆடி", "soil": "செம்மண்"},
    {"crop": "sorghum", "tamil": "சோளம்", "N": 60, "P": 30, "K": 30, "temp": 27, "hum": 55, "ph": 6.7, "rain": 55, "season": "ஆடி", "soil": "செம்மண்"},
    {"crop": "pearl_millet", "tamil": "கம்பு", "N": 45, "P": 20, "K": 20, "temp": 30, "hum": 50, "ph": 6.8, "rain": 45, "season": "ஆடி", "soil": "மணல் மண்"},
    {"crop": "blackgram", "tamil": "உளுந்து", "N": 20, "P": 40, "K": 20, "temp": 28, "hum": 65, "ph": 6.5, "rain": 60, "season": "ஆடி", "soil": "செம்மண்"},
    {"crop": "greengram", "tamil": "பாசிப்பயறு", "N": 20, "P": 40, "K": 20, "temp": 27, "hum": 60, "ph": 6.4, "rain": 55, "season": "ஆடி", "soil": "செம்மண்"},
    {"crop": "redgram", "tamil": "துவரை", "N": 25, "P": 50, "K": 20, "temp": 28, "hum": 60, "ph": 6.8, "rain": 70, "season": "ஆடி", "soil": "செம்மண்"},
    {"crop": "sesame", "tamil": "எள்", "N": 30, "P": 20, "K": 20, "temp": 27, "hum": 50, "ph": 6.5, "rain": 45, "season": "ஆடி", "soil": "மணல் மண்"},
    {"crop": "sunflower", "tamil": "சூரியகாந்தி", "N": 60, "P": 40, "K": 40, "temp": 24, "hum": 55, "ph": 6.8, "rain": 60, "season": "ஐப்பசி", "soil": "செம்மண்"},
    {"crop": "potato", "tamil": "உருளைக்கிழங்கு", "N": 120, "P": 60, "K": 100, "temp": 18, "hum": 65, "ph": 5.8, "rain": 60, "season": "மார்கழி", "soil": "கரிசல் மண்"},
    {"crop": "tapioca", "tamil": "மரவள்ளிக்கிழங்கு", "N": 75, "P": 50, "K": 100, "temp": 27, "hum": 70, "ph": 6.0, "rain": 100, "season": "சித்திரை", "soil": "செம்மண்"},
    {"crop": "carrot", "tamil": "காரட்", "N": 80, "P": 40, "K": 60, "temp": 18, "hum": 65, "ph": 6.3, "rain": 55, "season": "மார்கழி", "soil": "கரிசல் மண்"},
    {"crop": "beetroot", "tamil": "பீட்ரூட்", "N": 70, "P": 35, "K": 60, "temp": 20, "hum": 65, "ph": 6.4, "rain": 55, "season": "மார்கழி", "soil": "கரிசல் மண்"},
    {"crop": "garlic", "tamil": "பூண்டு", "N": 75, "P": 40, "K": 50, "temp": 20, "hum": 60, "ph": 6.5, "rain": 40, "season": "மார்கழி", "soil": "செம்மண்"},
    {"crop": "ginger", "tamil": "இஞ்சி", "N": 80, "P": 50, "K": 100, "temp": 25, "hum": 80, "ph": 5.8, "rain": 150, "season": "ஆடி", "soil": "கரிசல் மண்"},
    {"crop": "coriander", "tamil": "கொத்தமல்லி", "N": 40, "P": 20, "K": 20, "temp": 22, "hum": 55, "ph": 6.5, "rain": 35, "season": "மார்கழி", "soil": "செம்மண்"},
    {"crop": "okra", "tamil": "வெண்டைக்காய்", "N": 80, "P": 40, "K": 50, "temp": 26, "hum": 70, "ph": 6.5, "rain": 70, "season": "ஐப்பசி", "soil": "செம்மண்"},
    {"crop": "cabbage", "tamil": "முட்டைக்கோஸ்", "N": 120, "P": 60, "K": 60, "temp": 18, "hum": 70, "ph": 6.5, "rain": 60, "season": "மார்கழி", "soil": "கரிசல் மண்"},
    {"crop": "cauliflower", "tamil": "காலிஃபிளவர்", "N": 120, "P": 60, "K": 60, "temp": 17, "hum": 70, "ph": 6.4, "rain": 60, "season": "மார்கழி", "soil": "கரிசல் மண்"},
    {"crop": "drumstick", "tamil": "முருங்கைக்காய்", "N": 50, "P": 25, "K": 40, "temp": 28, "hum": 55, "ph": 6.8, "rain": 45, "season": "சித்திரை", "soil": "செம்மண்"},
    {"crop": "jasmine", "tamil": "மல்லிகை", "N": 60, "P": 30, "K": 60, "temp": 26, "hum": 65, "ph": 6.5, "rain": 60, "season": "சித்திரை", "soil": "செம்மண்"},
    {"crop": "guava", "tamil": "கொய்யா", "N": 60, "P": 40, "K": 60, "temp": 26, "hum": 65, "ph": 6.5, "rain": 70, "season": "வருடம் முழுவதும்", "soil": "செம்மண்"},
    {"crop": "papaya", "tamil": "பப்பாளி", "N": 100, "P": 60, "K": 100, "temp": 27, "hum": 75, "ph": 6.2, "rain": 100, "season": "வருடம் முழுவதும்", "soil": "செம்மண்"},
    {"crop": "watermelon", "tamil": "தர்பூசணி", "N": 50, "P": 25, "K": 40, "temp": 27, "hum": 60, "ph": 6.5, "rain": 40, "season": "சித்திரை", "soil": "மணல் மண்"},
]

SUBSIDIES: List[Dict[str, str]] = [
    {"name": "PM-KISAN", "tamil_name": "பிரதம மந்திரி கிசான் நிதி திட்டம்", "category": "central", "amount": "₹6,000/ஆண்டு", "amount_en": "₹6,000/year", "desc": "நிலமுள்ள விவசாய குடும்பங்களுக்கு ஆண்டுக்கு ₹6,000 நேரடி வருமான உதவி (3 தவணைகள்).", "desc_en": "Direct income support of ₹6,000 per year in 3 installments for landholding farmer families.", "eligibility": "தகுதியான நிலமுள்ள விவசாய குடும்பங்கள்", "link": "https://pmkisan.gov.in"},
    {"name": "PMFBY Crop Insurance", "tamil_name": "பிரதம மந்திரி பயிர் காப்பீடு திட்டம்", "category": "central", "amount": "குறைந்த பிரீமியம்", "amount_en": "Low Premium", "desc": "இயற்கை பேரிடர், வெள்ளம், வறட்சியால் பயிர் சேதம் ஏற்பட்டால் காப்பீடு தொகை.", "desc_en": "Crop insurance coverage against natural disasters, flood, and drought.", "eligibility": "பயிர் சாகுபடி செய்யும் அனைத்து விவசாயிகளும்", "link": "https://pmfby.gov.in"},
    {"name": "Soil Health Card", "tamil_name": "மண் சுகாதார அட்டை திட்டம்", "category": "central", "amount": "இலவச மண் பரிசோதனை", "amount_en": "Free Soil Testing", "desc": "மண்ணின் சத்து மற்றும் அமிலத்தன்மை அறிந்து சரியான உரப் பரிந்துரை பெறும் அட்டை.", "desc_en": "Soil NPK and pH testing card with tailored fertilizer recommendations.", "eligibility": "அனைத்து விவசாயிகளும்", "link": "https://soilhealth.dac.gov.in"},
    {"name": "Kisan Credit Card (KCC)", "tamil_name": "கிசான் கடன் அட்டை திட்டம்", "category": "loan", "amount": "₹3–5 லட்சம் வரை கடன்", "amount_en": "Up to ₹3–5L Credit", "desc": "விதை, உரம், பூச்சிக்கொல்லி வாங்க சலுகை வட்டியிலான குறுகியகால கடன்.", "desc_en": "Low-interest short-term agricultural credit for seeds, fertilizers, and inputs.", "eligibility": "விவசாயிகள், கால்நடை / மீன்வள உற்பத்தியாளர்கள்", "link": "https://www.nabard.org"},
    {"name": "Interest Subvention Scheme", "tamil_name": "வட்டி தள்ளுபடி திட்டம்", "category": "loan", "amount": "3% கூடுதல் வட்டி சலுகை", "amount_en": "Up to 3% Interest Relief", "desc": "பயிர் கடனை காலத்திற்குள் திருப்பிச் செலுத்தும் விவசாயிகளுக்கு கூடுதல் வட்டி சலுகை.", "desc_en": "Additional interest subvention for prompt repayment of short-term crop loans.", "eligibility": "பயிர் கடன் பெற்ற விவசாயிகள்", "link": "https://agricoop.nic.in"},
    {"name": "TN Micro Irrigation Subsidy", "tamil_name": "சொட்டு / தெளிப்பு நீர்ப்பாசன மானியம்", "category": "irrigation", "amount": "75–100% வரை மானியம்", "amount_en": "75–100% Subsidy", "desc": "தமிழ்நாடு தோட்டக்கலை துறையின் நுண்ணீர் பாசன மானியத்திற்கு ஆன்லைன் விண்ணப்ப தளம்.", "desc_en": "Online application portal for Tamil Nadu drip and sprinkler micro-irrigation subsidies.", "eligibility": "தமிழ்நாடு விவசாயிகள்", "link": "https://tnhorticulture.tn.gov.in:8080/Subsidy/ApplySubsidy"},
    {"name": "TN PMKSY Micro Irrigation", "tamil_name": "தமிழ்நாடு நுண்ணீர் பாசன திட்டம்", "category": "irrigation", "amount": "55–100% மானியம்", "amount_en": "55–100% Subsidy", "desc": "ஒரு துளி அதிக விளைச்சல் திட்டத்தின் கீழ் தமிழ்நாட்டில் நுண்ணீர் பாசன உதவி.", "desc_en": "Per Drop More Crop micro-irrigation subsidy scheme in Tamil Nadu.", "eligibility": "தமிழ்நாடு விவசாயிகள்", "link": "https://aed.tn.gov.in/en/schemes/water-management/pmksy-mimis-swma/"},
    {"name": "DAP / NPK Fertilizer Subsidy", "tamil_name": "கலப்பு உர மானியத் திட்டம்", "category": "fertilizer", "amount": "மானிய விலை", "amount_en": "NBS Subsidized Rate", "desc": "யூரியா மற்றும் கலப்பு உரங்களுக்கு மத்திய அரசின் நேரடி மானியம்.", "desc_en": "Nutrient-Based Subsidy (NBS) support on urea, DAP, and complex fertilizers.", "eligibility": "அனைத்து விவசாயிகளும்", "link": "https://fert.nic.in/en/subsidies/complex-fertilizers"},
    {"name": "TN Free Power – Agriculture", "tamil_name": "தமிழ்நாடு விவசாய இலவச மின்சாரம்", "category": "state", "amount": "இலவச மின்சாரம்", "amount_en": "Free Electricity", "desc": "விவசாய மோட்டார் பம்புகளுக்கு தமிழ்நாடு அரசு வழங்கும் இலவச மின் சேவை.", "desc_en": "Free electricity supply provided by Tamil Nadu Government for agricultural pump sets.", "eligibility": "தமிழ்நாடு விவசாயிகள்", "link": "https://www.tangedco.org/en/consumer-info/agricultural-service/"},
    {"name": "TN Solar Powered Pump Sets", "tamil_name": "தமிழ்நாடு சூரிய பம்ப்செட் மானியம்", "category": "irrigation", "amount": "80% வரை மானியம்", "amount_en": "Up to 80% Subsidy", "desc": "முதலமைச்சர் சூரிய சக்தி பம்ப்செட் திட்டம் மூலம் சூரிய பம்ப்செட் அமைக்க மானியம்.", "desc_en": "State subsidy for installing off-grid solar-powered irrigation pump sets.", "eligibility": "தமிழ்நாடு விவசாயிகள்", "link": "https://aed.tn.gov.in"},
    {"name": "PM-KUSUM Solar Pumps", "tamil_name": "சூரிய நீர்ப்பாசன பம்ப் திட்டம்", "category": "irrigation", "amount": "60%+ மானியம்", "amount_en": "60%+ Subsidy", "desc": "சூரிய நீர்ப்பாசன பம்ப்களுக்கு மத்திய மற்றும் மாநில அரசு மானியம்.", "desc_en": "Central & State subsidy for solar irrigation pumps under PM-KUSUM.", "eligibility": "தகுதியான விவசாயிகள்", "link": "https://mnre.gov.in/pm-kusum"},
    {"name": "TN Horticulture Schemes", "tamil_name": "தமிழ்நாடு தோட்டக்கலை திட்டங்கள்", "category": "state", "amount": "பயிர் அடிப்படையில் மானியம்", "amount_en": "Crop-wise Subsidy", "desc": "தோட்டக்கலை, நாற்றங்கால் மற்றும் குளிர்பதன கிடங்கு மானியத் திட்டங்கள்.", "desc_en": "Subsidies for horticulture nurseries, polyhouses, and post-harvest cold storage.", "eligibility": "தமிழ்நாடு தோட்டக்கலை விவசாயிகள்", "link": "https://tnhorticulture.tn.gov.in"},
    {"name": "TNIAMP – Horticulture & Water", "tamil_name": "தமிழ்நாடு நீர்ப்பாசன நவீனமயமாக்கல் திட்டம்", "category": "irrigation", "amount": "திட்ட பின்அடை மானியம்", "amount_en": "Project-based Subsidy", "desc": "நீர்ப்பாசன நவீனமயமாக்கல் மற்றும் தோட்டக்கலை மேம்பாட்டு திட்டங்கள்.", "desc_en": "Modernized tank irrigation and horticulture productivity support.", "eligibility": "திட்டப் பகுதி விவசாயிகள்", "link": "https://coimbatore.nic.in/department-of-horticulture-plantation-crops/"},
    {"name": "MIDH – Horticulture Mission", "tamil_name": "தோட்டக்கலை ஒருங்கிணைந்த மேம்பாட்டு திட்டம்", "category": "state", "amount": "கிடங்கு மற்றும் நாற்று மானியம்", "amount_en": "Storage & Nursery Grant", "desc": "மாவட்ட அளவில் தோட்டக்கலை மற்றும் குளிர்சாதன கிடங்கு அமைக்க உதவி.", "desc_en": "District-level support for planting material, cold storage, and processing.", "eligibility": "தோட்டக்கலை விவசாயிகள்", "link": "https://midh.gov.in"},
    {"name": "Rural Godown / Warehouse", "tamil_name": "கிராமிய கிடங்கு / களஞ்சியம் திட்டம்", "category": "loan", "amount": "மூலதன மானியம் மற்றும் கடன்", "amount_en": "Capital Subsidy + Loan", "desc": "விளைபொருட்களை சேமித்து நல்ல விலைக்கு விற்க கிராமிய கிடங்கு அமைக்க உதவி.", "desc_en": "NABARD capital subsidy and credit for building rural crop storage warehouses.", "eligibility": "விவசாயிகள், உழவர் குழுக்கள்", "link": "https://www.nabard.org"},
    {"name": "e-NAM National Agriculture Market", "tamil_name": "தேசிய மின்னணு வேளாண் சந்தை", "category": "central", "amount": "மின்னணு ஏல வசதி", "amount_en": "Online Bidding Access", "desc": "தமிழ்நாட்டு ஒழுங்குமுறை விற்பனைக் கூடங்களில் வெளிப்படையான மின்னணு ஏல விற்பனை.", "desc_en": "Transparent pan-India electronic auction platform across regulated mandis.", "eligibility": "பதிவு செய்த விவசாயிகள்", "link": "https://enam.gov.in"},
]


def recommend_crops(
    nitrogen: float,
    phosphorus: float,
    potassium: float,
    temperature: float,
    humidity: float,
    ph: float,
    rainfall: float,
) -> Dict[str, Any]:
    """Recommends top 3 crops based on normalized soil & climate feature distance."""
    results = []
    for c in CROP_DATA:
        dist = (
            abs(nitrogen - c["N"]) / 200.0
            + abs(phosphorus - c["P"]) / 100.0
            + abs(potassium - c["K"]) / 300.0
            + abs(temperature - c["temp"]) / 30.0
            + abs(humidity - c["hum"]) / 100.0
            + abs(ph - c["ph"]) / 14.0
            + abs(rainfall - c["rain"]) / 300.0
        )
        match_pct = max(0, min(100, round((1.0 - min(dist / 2.5, 1.0)) * 100)))
        results.append({
            "crop": c["crop"],
            "tamil_name": c["tamil"],
            "season": c["season"],
            "season_en": SEASON_EN_MAP.get(c["season"], c["season"]),
            "soil": c["soil"],
            "soil_en": SOIL_EN_MAP.get(c["soil"], c["soil"]),
            "distance": round(dist, 3),
            "match_pct": match_pct,
        })
    results.sort(key=lambda x: x["distance"])
    best = results[0]
    return {
        "best_crop": best["tamil_name"],
        "best_english": best["crop"],
        "season": best["season"],
        "season_en": best["season_en"],
        "soil": best["soil"],
        "soil_en": best["soil_en"],
        "match_pct": best["match_pct"],
        "top3": results[:3],
    }


def search_subsidies(query: str = "", category: str = "all") -> List[Dict[str, str]]:
    """Filters subsidies by category and bilingual search query."""
    items = SUBSIDIES
    if category and category != "all":
        items = [s for s in items if s["category"] == category]
    q = (query or "").strip().lower()
    if not q:
        return items
    matched = [
        s for s in items
        if q in s["name"].lower()
        or q in s["tamil_name"].lower()
        or q in s["desc"].lower()
        or q in s["category"].lower()
    ]
    return matched


async def fetch_weather(
    city: Optional[str] = None,
    lat: Optional[float] = None,
    lon: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Fetches current weather + 5-day forecast.
    Uses OpenWeatherMap when OPENWEATHER_API_KEY is configured, otherwise uses Open-Meteo (real live API).
    Returns {"ok": False, "error": ...} on failure.
    """
    if not city and (lat is None or lon is None):
        return {"ok": False, "error": "Location or coordinates are required."}

    if OPENWEATHER_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=10) as hc:
                if lat is not None and lon is not None:
                    cur_url = f"https://api.openweathermap.org/data/2.5/weather?lat={lat}&lon={lon}&appid={OPENWEATHER_API_KEY}&units=metric"
                    fore_url = f"https://api.openweathermap.org/data/2.5/forecast?lat={lat}&lon={lon}&appid={OPENWEATHER_API_KEY}&units=metric"
                else:
                    cur_url = f"https://api.openweathermap.org/data/2.5/weather?q={city}&appid={OPENWEATHER_API_KEY}&units=metric"
                    fore_url = f"https://api.openweathermap.org/data/2.5/forecast?q={city}&appid={OPENWEATHER_API_KEY}&units=metric"

                cr = await hc.get(cur_url)
                fr = await hc.get(fore_url)
                if cr.status_code == 404:
                    return {"ok": False, "error": f"City '{city}' not found in OpenWeatherMap."}
                if cr.status_code != 200:
                    return {"ok": False, "error": f"OpenWeatherMap HTTP {cr.status_code}"}

                cd = cr.json()
                fd = fr.json()
                today = {
                    "temp": round(cd["main"]["temp"]),
                    "feels": round(cd["main"]["feels_like"]),
                    "temp_min": round(cd["main"]["temp_min"]),
                    "temp_max": round(cd["main"]["temp_max"]),
                    "humidity": cd["main"]["humidity"],
                    "wind": round(cd["wind"]["speed"] * 3.6),
                    "desc": cd["weather"][0]["description"],
                    "icon": _get_weather_icon(cd["weather"][0]["description"]),
                }
                base = datetime.now()
                fore_map = {}
                for item in fd.get("list", []):
                    d = item["dt_txt"][:10]
                    if d not in fore_map:
                        fore_map[d] = item

                days = []
                for off in range(5):
                    target = base + timedelta(days=off)
                    tstr = target.strftime("%Y-%m-%d")
                    dname = DAYS_TA[target.weekday()]
                    ddate = target.strftime("%d/%m")
                    if off == 0:
                        days.append({"day": dname, "date": ddate, "is_today": True, **today})
                    elif tstr in fore_map:
                        fi = fore_map[tstr]
                        desc = fi["weather"][0]["description"]
                        days.append({
                            "day": dname, "date": ddate, "is_today": False,
                            "temp": round(fi["main"]["temp"]),
                            "temp_min": round(fi["main"]["temp_min"]),
                            "temp_max": round(fi["main"]["temp_max"]),
                            "humidity": fi["main"]["humidity"],
                            "wind": round(fi["wind"]["speed"] * 3.6),
                            "desc": desc, "icon": _get_weather_icon(desc),
                        })
                return {"ok": True, "source": "openweathermap", "city": cd.get("name", city), "today": today, "days": days}
        except Exception as e:
            return {"ok": False, "error": f"Weather API failure: {e}"}

    # Free Open-Meteo fallback (no API key needed, real live data)
    try:
        async with httpx.AsyncClient(timeout=10) as hc:
            resolved_name = city or f"{lat},{lon}"
            if lat is None or lon is None:
                geo = await hc.get(
                    "https://geocoding-api.open-meteo.com/v1/search",
                    params={"name": city, "count": 1, "language": "en", "format": "json"},
                )
                if geo.status_code != 200:
                    return {"ok": False, "error": f"Weather geocoding failed (HTTP {geo.status_code})."}
                gdata = geo.json()
                results = gdata.get("results") or []
                if not results:
                    return {"ok": False, "error": f"Location '{city}' could not be geocoded."}
                lat = results[0]["latitude"]
                lon = results[0]["longitude"]
                resolved_name = results[0].get("name", city)

            wres = await hc.get(
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "current": "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m",
                    "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum",
                    "timezone": "Asia/Kolkata",
                    "forecast_days": 5,
                },
            )
            if wres.status_code != 200:
                return {"ok": False, "error": f"Open-Meteo HTTP {wres.status_code}"}
            wd = wres.json()
            cur = wd.get("current", {})
            daily = wd.get("daily", {})
            w_desc, w_icon = WMO_WEATHER_MAP.get(int(cur.get("weather_code", 0)), ("Clear", "☀️"))
            today = {
                "temp": round(cur.get("temperature_2m", 28)),
                "feels": round(cur.get("apparent_temperature", cur.get("temperature_2m", 28))),
                "temp_min": round((daily.get("temperature_2m_min") or [24])[0]),
                "temp_max": round((daily.get("temperature_2m_max") or [33])[0]),
                "humidity": round(cur.get("relative_humidity_2m", 65)),
                "wind": round(cur.get("wind_speed_10m", 10)),
                "desc": w_desc,
                "desc_ta": DESC_TA_MAP.get(w_desc.lower(), w_desc),
                "icon": w_icon,
            }
            days = []
            dates = daily.get("time", [])
            for idx, dstr in enumerate(dates[:5]):
                dt = datetime.strptime(dstr, "%Y-%m-%d")
                d_code = int((daily.get("weather_code") or [0] * 5)[idx])
                ddesc, dicon = WMO_WEATHER_MAP.get(d_code, ("Clear", "☀️"))
                tmax = round((daily.get("temperature_2m_max") or [32] * 5)[idx])
                tmin = round((daily.get("temperature_2m_min") or [24] * 5)[idx])
                days.append({
                    "day": DAYS_TA[dt.weekday()],
                    "day_en": DAYS_EN[dt.weekday()],
                    "date": dt.strftime("%d/%m"),
                    "is_today": idx == 0,
                    "temp": round((tmax + tmin) / 2) if idx > 0 else today["temp"],
                    "temp_min": tmin,
                    "temp_max": tmax,
                    "humidity": today["humidity"],
                    "wind": today["wind"],
                    "desc": ddesc,
                    "desc_ta": DESC_TA_MAP.get(ddesc.lower(), ddesc),
                    "icon": dicon,
                    "rain_mm": (daily.get("precipitation_sum") or [0] * 5)[idx],
                })
            return {"ok": True, "source": "open-meteo", "city": resolved_name, "today": today, "days": days}
    except Exception as e:
        return {"ok": False, "error": f"Weather service unavailable: {e}"}


def analyze_fertilizer_label(image_bytes: bytes, mime: str = "image/jpeg") -> Dict[str, Any]:
    """Reads fertilizer/pesticide bottle label using Groq Vision model and translates dosage to Tamil."""
    if not image_bytes:
        return {"success": False, "error": "படம் காலியாக உள்ளது (Image is empty)."}
    if not GROQ_API_KEY:
        return {
            "success": False,
            "error": "GROQ_API_KEY is not configured in .env. Add GROQ_API_KEY to use Vision OCR.",
        }
    try:
        from groq import Groq
        client = Groq(api_key=GROQ_API_KEY)
        image_data_url = f"data:{mime};base64,{base64.b64encode(image_bytes).decode()}"
        prompt = """
இந்த படத்தில் இருக்கும் உர / பூச்சிமருந்து / இரசாயன பாட்டில் அல்லது பையின் லேபலை வாசிக்கவும்.
JSON மட்டும் return செய்யவும்:
{
  "product_name": "",
  "label_text": "",
  "dosage_english": "",
  "dosage_tamil": "",
  "warning_tamil": ""
}
அளவு தெளிவாக தெரியாவிட்டால் யூகிக்க வேண்டாம், நேராக சொல்லவும்.
"""
        completion = client.chat.completions.create(
            model=LLM_VISION_MODEL,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {"type": "image_url", "image_url": {"url": image_data_url}},
                    ],
                }
            ],
            temperature=0.2,
            max_tokens=800,
        )
        raw = (completion.choices[0].message.content or "").strip()
        json_str = raw
        m = re.search(r"```(?:json)?(.*?)```", raw, re.DOTALL | re.IGNORECASE)
        if m:
            json_str = m.group(1).strip()
        elif not (raw.startswith("{") and raw.endswith("}")):
            m2 = re.search(r"\{.*\}", raw, re.DOTALL)
            if m2:
                json_str = m2.group(0).strip()
        try:
            data = json.loads(json_str)
            return {
                "success": True,
                "product_name": data.get("product_name", ""),
                "label_text": data.get("label_text", ""),
                "dosage_english": data.get("dosage_english", ""),
                "dosage_tamil": data.get("dosage_tamil", ""),
                "warning_tamil": data.get("warning_tamil", ""),
            }
        except Exception:
            return {
                "success": True,
                "product_name": "",
                "label_text": raw,
                "dosage_english": "",
                "dosage_tamil": "JSON-ஆக பிரிக்க முடியவில்லை. மேலே உள்ள உரையை சரிபார்க்கவும்.",
                "warning_tamil": "அளவு தெளிவாக தெரியாவிட்டால் பயன்படுத்துவதற்கு முன் வேளாண் அலுவலரிடம் உறுதி செய்யவும்.",
            }
    except Exception as e:
        return {"success": False, "error": f"{type(e).__name__}: {e}"}
