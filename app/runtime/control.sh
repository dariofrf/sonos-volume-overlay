#!/bin/sh
set -eu
BASE=$(dirname "$(readlink -f "$0")")
DIR=/var/lib/sonos-volume-overlay
HOOK=/var/lib/webosbrew/init.d/92-sonos-volume-overlay
PID=/tmp/sonos-volume-overlay.pid
WATCH="$BASE/watcher.js"
[ "$(id -u)" = 0 ] || { echo root-required; exit 1; }
umask 077
mkdir -p "$DIR" /tmp/sonos-volume-state
running() {
 [ -f "$PID" ] || return 1
 p=$(cat "$PID")
 case "$p" in ''|*[!0-9]*) return 1;; esac
 kill -0 "$p" 2>/dev/null || return 1
 tr '\000' ' ' < "/proc/$p/cmdline" 2>/dev/null | grep -Fq "$WATCH"
}
start() {
 if running; then return; fi
 rm -f "/tmp/sonos-volume-state/status.json"
 [ -x /usr/bin/node ] && [ -x /usr/bin/luna-send ] || { echo prerequisites-missing; exit 1; }
 # Recover a previous runtime OSD change after an interrupted service.
 /usr/bin/node "$BASE/osd.js" || true
 /usr/bin/node "$WATCH" </dev/null >/tmp/sonos-volume-overlay.log 2>&1 &
 echo $! > "$PID"
}
stop() {
 if running; then
  kill "$p" 2>/dev/null || true
  i=0; while running && [ "$i" -lt 22 ]; do sleep 1; i=$((i+1)); done
  if running; then echo watcher-still-running; exit 1; fi
 fi
 /usr/bin/node "$BASE/osd.js"
 rm -f "$PID" "/tmp/sonos-volume-state/status.json"
}
case "${1:-}" in
 save)
  /usr/bin/node -e 'var fs=require("fs"),s=require(process.argv[1]),ip=process.argv[2],d=Number(process.argv[3]),pos=process.argv[4],hide=process.argv[5];if(!s.validIP(ip)||[1500,2000,3000,4000].indexOf(d)<0||["left","right"].indexOf(pos)<0)process.exit(2);if(["true","false"].indexOf(hide)<0)process.exit(2);var f=process.argv[6],design=process.argv[7];if(["liquid","minimal","mint","amber","classic"].indexOf(design)<0)process.exit(2);fs.writeFileSync(f+".tmp",JSON.stringify({ip:ip,duration:d,position:pos,design:design,hideNative:hide==="true"}),{mode:384});fs.renameSync(f+".tmp",f);' "$BASE/sonos.js" "$2" "$3" "$4" "${5:-false}" "$DIR/config.json" "${6:-liquid}"
  ;;
 enable)
  mkdir -p /var/lib/webosbrew/init.d
  chmod 755 "$BASE/92-sonos-volume-overlay" 
  ln -sf "$BASE/92-sonos-volume-overlay" "$HOOK"
  if running; then stop; fi
  start ;;
 start) if running; then stop; fi; start ;;
 disable) rm -f "$HOOK"; stop ;;
 status)
  if running; then echo running; else echo stopped; fi
  if [ -L "$HOOK" ]; then echo autostart; fi
  if [ -f "$DIR/config.json" ]; then cat "$DIR/config.json"; echo; fi
  if [ -f "/tmp/sonos-volume-state/status.json" ]; then cat "/tmp/sonos-volume-state/status.json"; echo; fi ;;
 *) exit 2 ;;
esac
echo SONOS_OK
