#!/bin/bash
set -eu

display_number=99
rm -f "/tmp/.X${display_number}-lock" "/tmp/.X11-unix/X${display_number}"
Xvfb ":${display_number}" -screen 0 1920x1080x24 -nolisten tcp -ac >/tmp/xvfb.log 2>&1 &
xvfb_pid=$!

attempt=0
while [ ! -S "/tmp/.X11-unix/X${display_number}" ]; do
	if ! kill -0 "$xvfb_pid" 2>/dev/null; then
		cat /tmp/xvfb.log >&2
		exit 1
	fi
	attempt=$((attempt + 1))
	if [ "$attempt" -ge 50 ]; then
		kill "$xvfb_pid" 2>/dev/null || true
		cat /tmp/xvfb.log >&2
		exit 1
	fi
	sleep 0.1
done

export DISPLAY=":${display_number}"

start_token() {
	# A dead token service leaves its browser behind.
	pkill -KILL chrome 2>/dev/null || true
	bun dist/index.js &
	token_pid=$!
}
start_engine() {
	./sabr-test &
	engine_pid=$!
}

# bun does not end on TERM once its browser runs: what is left after 5 s is killed.
stop_all() {
	kill -TERM "$token_pid" "$engine_pid" 2>/dev/null || true
	for _ in $(seq 1 50); do
		kill -0 "$token_pid" 2>/dev/null || kill -0 "$engine_pid" 2>/dev/null || return 0
		sleep 0.1
	done
	kill -KILL "$token_pid" "$engine_pid" 2>/dev/null || true
}

trap 'stop_all; exit 0' TERM INT
start_token
start_engine

# A process that dies is started again alone, so the other keeps its state. Six deaths within a minute, or a dead
# display, end the container: Docker restarts it whole.
deaths=0
since=$SECONDS
while :; do
	wait -n "$token_pid" "$engine_pid" "$xvfb_pid" || true
	if [ $((SECONDS - since)) -gt 60 ]; then
		deaths=0
		since=$SECONDS
	fi
	deaths=$((deaths + 1))
	if [ "$deaths" -ge 6 ] || ! kill -0 "$xvfb_pid" 2>/dev/null; then
		echo "entrypoint: giving up, deaths=$deaths" >&2
		stop_all
		exit 1
	fi
	sleep 0.5
	if ! kill -0 "$engine_pid" 2>/dev/null; then
		echo "entrypoint: engine died, starting it again" >&2
		start_engine
	fi
	if ! kill -0 "$token_pid" 2>/dev/null; then
		echo "entrypoint: token service died, starting it again" >&2
		start_token
	fi
done
