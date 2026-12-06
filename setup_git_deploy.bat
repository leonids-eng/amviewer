@echo off
setlocal
cd /d "%~dp0"

set "GIT_EXE=%LOCALAPPDATA%\Programs\Git\cmd\git.exe"
if not exist "%GIT_EXE%" set "GIT_EXE=C:\Program Files\Git\cmd\git.exe"
if not exist "%GIT_EXE%" set "GIT_EXE=git"

echo ============================================================
echo AMViewer GitHub Initial Push Setup
echo Repo: https://github.com/leonids-eng/amviewer.git
echo ============================================================
echo Using Git: %GIT_EXE%
"%GIT_EXE%" --version
if errorlevel 1 (
    echo [ERROR] Git not found.
    pause
    exit /b 1
)

"%GIT_EXE%" config --global credential.helper manager
"%GIT_EXE%" branch -M main
"%GIT_EXE%" remote set-url origin https://github.com/leonids-eng/amviewer.git

echo.
echo [STEP 1] Pushing to GitHub (Browser sign-in window will open)...
set GCM_INTERACTIVE=always
"%GIT_EXE%" push -u origin main
if errorlevel 1 (
    echo.
    echo [WARN] Push failed. Check GitHub login and try again.
    pause
    exit /b 1
)

echo.
echo [SUCCESS] Initial push completed!
echo Cloudflare will now build and publish AMViewer automatically.
pause
