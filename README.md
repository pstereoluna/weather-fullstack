# Weather Notebook

This covers both parts of the PM Accelerator technical assessment.

The React frontend shows current weather, air quality and a five-day forecast for a city or your GPS location.
The Flask backend gets the data from [Open-Meteo](https://open-meteo.com/) and saves each search in SQLite, where you can view, update, delete or export it as JSON.

## Run locally

Install Python 3 and Node.js 22 or later. From the project folder, run:

```bash
npm ci
npm run build
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python app.py
```

With Flask running, open [Weather Notebook](http://127.0.0.1:5058/) and search for a city.
You can also view the [Tokyo forecast as JSON](http://127.0.0.1:5058/weather?city=Tokyo).

Run `npm run build` again after editing the React source.

Run the tests with `.venv/bin/python -m unittest`.
