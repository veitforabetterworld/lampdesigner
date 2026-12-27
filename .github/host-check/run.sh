node -v; ls /root/.nvm/versions/node 2>/dev/null; command -v java pmtiles osmium docker; free -m | sed -n 2,3p; uptime; df -h / /srv /mnt 2>/dev/null
for u in https://brouter.de/brouter/segments4/E5_N45.rd5 https://download.geofabrik.de/europe/germany/saarland-latest.osm.pbf https://download.geofabrik.de/index-v1-nogeom.json https://btrfs.openfreemap.com/files.txt; do echo "$u"; curl -sI -m 15 "$u" | grep -iE '^HTTP|content-length|last-mod|accept-ranges'; done
curl -s -m 20 https://brouter.de/brouter/segments4/ | grep -oE 'rd5">|[0-9]+(\.[0-9]+)?[MKG]? *$' | grep -v rd5 | awk '{v=$1; if(v~/M/)s+=v; else if(v~/K/)s+=v/1024; else if(v~/G/)s+=v*1024; else s+=v/1048576; n++} END{print "rd5 gesamt MB",s,"Dateien",n}'
curl -s -m 20 https://brouter.de/brouter/segments4/ | head -12
curl -s -m 30 https://btrfs.openfreemap.com/files.txt | grep planet | tail -6
ls -d /home/*/actions-runner* /root/veit* /opt/* /srv/* 2>/dev/null | head -30
# offline 1
