T=$(mktemp -d /var/tmp/mapx.XXXX); trap 'rm -rf "$T"' EXIT; cd $T
curl -sfL -m 40 https://github.com/protomaps/go-pmtiles/releases/download/v1.31.2/go-pmtiles_1.31.2_Linux_arm64.tar.gz | tar xz pmtiles
U=https://btrfs.openfreemap.com/areas/planet/20261227_080001_pt/tiles.pmtiles
nice ./pmtiles extract $U n.pmtiles --bbox=11.06,49.44,11.09,49.46 --minzoom=5 2>&1 | tail -1
(S=$(date +%s); nice timeout 100 ./pmtiles extract $U w.pmtiles --maxzoom=6 --download-threads=4 2>&1 | tail -1; echo "welt6 $(( $(date +%s)-S )) s $(stat -c %s w.pmtiles)") 
(nice timeout 60 ./pmtiles extract $U w5.pmtiles --maxzoom=5 2>&1 | tail -1; stat -c '%s welt5' w5.pmtiles)
ls -la; python3 -c "
import base64
s=base64.b64encode(open('n.pmtiles','rb').read()).decode()
for i in range(0,len(s),180): print('X'+s[i:i+180])"
