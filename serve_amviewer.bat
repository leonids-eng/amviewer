@echo off
cd /d "%~dp0"
echo ============================================================
echo AMViewer Local Server (Port 8081 - separate from KMViewer 8080)
echo PC URL: http://localhost:8081/
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do echo Mobile URL: http://%%a:8081/
echo ============================================================
python -m http.server 8081
pause
