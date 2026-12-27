cat > /root/tl-bench2.sh <<'B'
#!/bin/bash
M=/srv/veit/translate/model; IMG=ghcr.io/ggml-org/llama.cpp@sha256:997afcc08f53e946733e60c3677171103c47cd0d588b68375f30eca3978a5647
python3 -c "import json;d=json.load(open('/root/tl-req.json'));d['max_tokens']=60;json.dump(d,open('/root/tl-req2.json','w'))"
exec 8>>/srv/gh-runner/.ci-job.lock; flock -w 5400 8 || exit 1
docker stop veit-translate 2>/dev/null
v(){ n=$1; t=$2; shift 2; echo "== $n t=$t $(date +%T)"
docker run -d --rm --name veit-tl-bench --memory 4g --memory-swap 4g --cpus $t --cpu-shares 256 -p 127.0.0.1:5007:8080 -v $M:/m:ro $IMG -m /m/gemma-4-e4b-it-qat-q4.gguf -c 4096 -np 1 -t $t --no-webui --jinja --host 0.0.0.0 "$@" >/dev/null
for i in $(seq 90); do curl -fsS -o /dev/null http://127.0.0.1:5007/health 2>/dev/null && break; sleep 1; done
vmstat 5 5 | awk 'NR>3{s+=$9;so+=$8;id+=$15;wa+=$16;n++}END{}' & 
timeout 100 curl -sS -H 'content-type: application/json' -d @/root/tl-req2.json http://127.0.0.1:5007/v1/chat/completions | python3 -c "import json,sys;d=json.load(sys.stdin)['timings'];print('prompt/s %.1f gen/s %.2f'%(d['prompt_per_second'],d['predicted_per_second']))"
c=/sys/fs/cgroup/system.slice/docker-$(docker inspect -f '{{.Id}}' veit-tl-bench).scope; grep -E '^(anon|file|pgmajfault|workingset_refault_file) ' $c/memory.stat | tr '\n' ' '; grep MemAvail /proc/meminfo; vcgencmd get_throttled 2>/dev/null; vcgencmd measure_clock arm 2>/dev/null; uptime
docker stop -t 2 veit-tl-bench >/dev/null; sleep 2; }
v repack 3; v norepack 2 --no-repack; v norepack 3 --no-repack; echo FERTIG
B
chmod 700 /root/tl-bench2.sh; systemctl reset-failed tl-bench2 2>/dev/null; systemd-run --unit tl-bench2 --property=StandardOutput=file:/root/tl-bench.log --property=StandardError=file:/root/tl-bench.log /root/tl-bench2.sh; sleep 3; systemctl is-active tl-bench2; ps -eo pcpu,rss,comm --sort=-pcpu | head -8
