@echo off
chcp 65001 > nul
cd /d "%~dp0"
echo ============================================================
echo AMViewer (Aucfan Mobile Viewer / ASIN不要・オークファン専用)
echo ※ KMViewer(8080) のキャッシュ干渉を防ぐため、専用ポート 8081 で起動します
echo 同一Wi-Fi内のスマホから以下のアドレスへアクセスしてください:
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
    for /f "tokens=*" %%b in ("%%a") do echo   http://%%b:8081/
)
echo   (PCローカル確認用: http://localhost:8081/)
echo ============================================================
python -m http.server 8081
pause
