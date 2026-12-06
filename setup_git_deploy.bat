@echo off
chcp 65001 > nul
setlocal
cd /d "%~dp0"

set "GIT_EXE=git"
where git >nul 2>nul
if errorlevel 1 (
    if exist "C:\Program Files\Git\cmd\git.exe" (
        set "GIT_EXE=C:\Program Files\Git\cmd\git.exe"
    ) else if exist "%LOCALAPPDATA%\Programs\Git\cmd\git.exe" (
        set "GIT_EXE=%LOCALAPPDATA%\Programs\Git\cmd\git.exe"
    ) else (
        echo [ERROR] Git がインストールされていません。
        echo 以下のコマンドで Git for Windows をインストール後、再度実行してください:
        echo   winget install --id Git.Git -e --source winget
        pause
        exit /b 1
    )
)

echo ============================================================
echo AMViewer Git 初期化 ＆ 初回プッシュセットアップ
echo リポジトリ: https://github.com/leonids-eng/amviewer.git
echo ============================================================

"%GIT_EXE%" init
"%GIT_EXE%" branch -M main

"%GIT_EXE%" config user.name >nul 2>nul
if errorlevel 1 (
    "%GIT_EXE%" config user.name "leonids-eng"
)
"%GIT_EXE%" config user.email >nul 2>nul
if errorlevel 1 (
    "%GIT_EXE%" config user.email "leonids-eng@users.noreply.github.com"
)

"%GIT_EXE%" remote get-url origin >nul 2>nul
if errorlevel 1 (
    "%GIT_EXE%" remote add origin https://github.com/leonids-eng/amviewer.git
) else (
    "%GIT_EXE%" remote set-url origin https://github.com/leonids-eng/amviewer.git
)

"%GIT_EXE%" add .
"%GIT_EXE%" diff --cached --quiet
if errorlevel 1 (
    "%GIT_EXE%" commit -m "Initial commit: AMViewer"
) else (
    echo [INFO] コミット対象の新規差分はありません。
)

echo.
echo [INFO] GitHub へ初回プッシュを実行します（初回はブラウザ認証画面が開きます）...
"%GIT_EXE%" push -u origin main
if errorlevel 1 (
    echo.
    echo [WARN] プッシュに失敗しました。
    echo GitHub Private リポジトリの認証（Windows資格情報マネージャーまたは gh auth login）を完了後、
    echo 再度このスクリプトを実行してください。
    pause
    exit /b 1
)

echo.
echo [完了] 初回プッシュが完了しました！
echo 今後は mercari_parser_mvp.py 実行時に自動で GitHub へプッシュされます。
pause
