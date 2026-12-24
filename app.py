import json
import sqlite3
from contextlib import contextmanager
from datetime import date, timedelta
from pathlib import Path

import requests
from flask import Flask, jsonify, request

app = Flask(__name__)
app.config["DATABASE"] = Path(__file__).with_name("weather.db")
FORECAST_DAYS = 5
MAX_PAST_DAYS = 30
MAX_FUTURE_DAYS = 7

SCHEMA = """
    CREATE TABLE IF NOT EXISTS searches (
        id INTEGER PRIMARY KEY,
        report TEXT NOT NULL
    )
"""


class InvalidInput(ValueError):
    pass


class UpstreamError(Exception):
    pass


class CityNotFound(Exception):
    pass


@app.errorhandler(CityNotFound)
def city_not_found(error):
    return {"error": "City not found"}, 404


@app.errorhandler(InvalidInput)
def invalid_input(error):
    return {"error": str(error)}, 400


@app.errorhandler(UpstreamError)
def upstream_error(error):
    app.logger.warning("Open-Meteo: %s", error)
    return {"error": "Could not load weather"}, 502


def get_json(url, **params):
    try:
        response = requests.get(url, params=params, timeout=8)
        response.raise_for_status()
        data = response.json()
    except requests.RequestException as error:
        raise UpstreamError("Request failed") from error

    if not isinstance(data, dict):
        raise UpstreamError("Expected a JSON object")
    return data


def parse_date_range(data):
    if "start" not in data and "end" not in data:
        return {"forecast_days": FORECAST_DAYS}

    try:
        start = date.fromisoformat(data["start"])
        end = date.fromisoformat(data["end"])
    except (KeyError, TypeError, ValueError) as error:
        raise InvalidInput("Enter both dates as YYYY-MM-DD") from error

    today = date.today()
    if start > end:
        raise InvalidInput("End date is before start date")
    earliest = today - timedelta(days=MAX_PAST_DAYS)
    latest = today + timedelta(days=MAX_FUTURE_DAYS)
    if start < earliest or end > latest:
        raise InvalidInput(f"Dates out of range (-{MAX_PAST_DAYS} to +{MAX_FUTURE_DAYS} days)")
    return {"start_date": start.isoformat(), "end_date": end.isoformat()}


def resolve_location(data):
    if "lat" in data or "lon" in data:
        lat, lon = data.get("lat"), data.get("lon")
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
            raise InvalidInput("Missing or invalid coordinates")
        if not -90 <= lat <= 90 or not -180 <= lon <= 180:
            raise InvalidInput("Coordinates out of range")
        lat, lon = round(lat, 2), round(lon, 2)
        return {
            "name": f"Local weather at {lat}, {lon}",
            "latitude": lat,
            "longitude": lon,
            "query": "",
        }

    city = data.get("city")
    if not isinstance(city, str) or not city.strip():
        raise InvalidInput("Enter a city")
    city = city.strip()
    if not 2 <= len(city) <= 100:
        raise InvalidInput("City name must be 2-100 characters")

    results = get_json(
        "https://geocoding-api.open-meteo.com/v1/search",
        name=city, count=1, language="en"
    ).get("results")
    if not results:
        raise CityNotFound()
    if not isinstance(results, list) or not isinstance(results[0], dict):
        raise UpstreamError("Invalid search results")
    place = results[0]
    if not {"name", "latitude", "longitude"} <= place.keys():
        raise UpstreamError("Incomplete location")
    return {**place, "query": city}


def fetch_weather(place, date_params):
    return get_json(
        "https://api.open-meteo.com/v1/forecast",
        latitude=place["latitude"],
        longitude=place["longitude"],
        timezone="auto",
        current="temperature_2m,weather_code",
        daily="temperature_2m_min,temperature_2m_max,weather_code",
        **date_params,
    )


def parse_daily(weather, date_params):
    try:
        daily = weather["daily"]
        columns = [daily[key] for key in
                   ("time", "temperature_2m_min", "temperature_2m_max", "weather_code")]
    except (KeyError, TypeError) as error:
        raise UpstreamError("Missing daily weather") from error

    if "start_date" in date_params:
        start = date.fromisoformat(date_params["start_date"])
        end = date.fromisoformat(date_params["end_date"])
        count = (end - start).days + 1
    else:
        count = date_params["forecast_days"]
    if not all(isinstance(values, list) and len(values) == count for values in columns):
        raise UpstreamError("Incomplete forecast")

    return [
        {"date": day, "low": low, "high": high, "weather_code": code}
        for day, low, high, code in zip(*columns)
    ]


def fetch_aqi_or_none(place):
    try:
        data = get_json(
            "https://air-quality-api.open-meteo.com/v1/air-quality",
            latitude=place["latitude"],
            longitude=place["longitude"],
            current="us_aqi",
        )
    except UpstreamError:
        return None
    current = data.get("current")
    return current.get("us_aqi") if isinstance(current, dict) else None


def build_record(data):
    if not isinstance(data, dict):
        raise InvalidInput("Expected a JSON object")
    date_params = parse_date_range(data)
    place = resolve_location(data)

    weather = fetch_weather(place, date_params)
    current = weather.get("current")
    if not isinstance(current, dict) or not isinstance(current.get("time"), str):
        raise UpstreamError("Missing local time")
    if not isinstance(current.get("temperature_2m"), (int, float)):
        raise UpstreamError("Missing temperature")

    days = parse_daily(weather, date_params)
    aqi = fetch_aqi_or_none(place)
    return assemble_record(place, current, days, aqi)


def assemble_record(place, current, days, aqi):
    current_temp_c = current["temperature_2m"]
    record = {
        "query": place["query"],
        "city": place["name"],
        "region": place.get("admin1"),
        "country": place.get("country"),
        "local_time": current["time"],
        "temperature": current_temp_c,
        "unit": "C",
        "weather_code": current.get("weather_code"),
        "forecast": days,
        "start": days[0]["date"],
        "end": days[-1]["date"],
        "aqi": aqi,
    }
    if not place["query"]:
        record.update(lat=place["latitude"], lon=place["longitude"])
    return record


@app.get("/")
def home():
    return app.send_static_file("index.html")


@app.post("/preview")
def preview_weather():
    return build_record(request.get_json(silent=True))


@app.get("/weather")
def weather():
    data = request.args.to_dict()
    if "lat" in data or "lon" in data:
        data["lat"] = request.args.get("lat", type=float)
        data["lon"] = request.args.get("lon", type=float)
    return build_record(data)


@contextmanager
def database():
    db = sqlite3.connect(app.config["DATABASE"])
    try:
        yield db
        db.commit()
    finally:
        db.close()


def init_db():
    with database() as db:
        db.executescript(SCHEMA)


init_db()


@app.post("/records")
def create_record():
    record = build_record(request.get_json(silent=True))

    with database() as connection:
        cursor = connection.execute(
            "INSERT INTO searches (report) VALUES (?)", (json.dumps(record),)
        )
        record["id"] = cursor.lastrowid
    return record, 201


def load_records():
    with database() as connection:
        rows = connection.execute("SELECT id, report FROM searches ORDER BY id DESC")
        records = []
        for record_id, saved_json in rows:
            record = json.loads(saved_json)
            record["id"] = record_id
            records.append(record)
    return records


@app.get("/records")
def list_records():
    return jsonify(load_records())


@app.get("/export")
def export_records():
    response = jsonify(load_records())
    response.headers["Content-Disposition"] = "attachment; filename=weather.json"
    return response


@app.put("/records/<int:record_id>")
def update_record(record_id):
    # Finish the network calls before opening a transaction so a failed refresh keeps the old record.
    record = build_record(request.get_json(silent=True))

    with database() as connection:
        change = connection.execute(
            "UPDATE searches SET report = ? WHERE id = ?", (json.dumps(record), record_id)
        )
        if not change.rowcount:
            return {"error": "Record not found"}, 404
        record["id"] = record_id
        return record


@app.delete("/records/<int:record_id>")
def delete_record(record_id):
    with database() as connection:
        change = connection.execute("DELETE FROM searches WHERE id = ?", (record_id,))
        if not change.rowcount:
            return {"error": "Record not found"}, 404
        return "", 204


if __name__ == "__main__":
    app.run(port=5058)
