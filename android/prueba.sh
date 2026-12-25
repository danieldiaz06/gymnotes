#!/bin/bash
# Prueba en el emulador de GitHub Actions: la app abre la web con Chrome.
set -e
P=com.misapps.gymnotes
mkdir -p capturas
# Sin la bienvenida de la primera vez de Chrome.
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
adb install -r "$1"
adb logcat -c
adb shell am start -n $P/com.google.androidbrowserhelper.trusted.LauncherActivity
sleep 25
adb exec-out screencap -p > capturas/gymnotes.png
adb logcat -d | grep -E "AndroidRuntime|$P|TWA|TrustedWeb|CustomTabs|cr_|START u0" | tail -60
adb shell dumpsys activity activities | grep ResumedActivity | grep com.android.chrome
if adb logcat -d -s AndroidRuntime:E | grep "$P"; then exit 1; fi
