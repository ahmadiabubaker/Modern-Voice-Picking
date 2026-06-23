@echo off
echo Starting Modern Voice Picking...
echo.
echo Open https://localhost:8000 in Chrome
echo (Accept the self-signed certificate warning)
echo Press Ctrl+C to stop
echo.
cd /d "%~dp0backend"
"C:\Users\abuba\AppData\Local\Programs\Python\Python313\python.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --ssl-keyfile key.pem --ssl-certfile cert.pem
