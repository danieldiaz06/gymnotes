#!/bin/bash
# Prueba en el emulador de GitHub Actions: la app abre la web con Chrome.
set -e
P=com.misapps.gymnotes
mkdir -p capturas
# Sin la bienvenida de la primera vez de Chrome.
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
adb install -r "$1"
# Recién arrancado, Android cierra y reinicia las apps de Google, Chrome incluido: se espera a que acabe.
sleep 30
adb logcat -c
adb shell am start -n $P/com.google.androidbrowserhelper.trusted.LauncherActivity
sleep 20
adb exec-out screencap -p > capturas/gymnotes.png
if adb logcat -d -s AndroidRuntime:E | grep -A3 "$P"; then exit 1; fi
adb shell dumpsys activity activities | grep ResumedActivity | grep com.android.chrome
adb shell pm verify-app-links --re-verify $P
sleep 10
adb shell pm get-app-links $P
