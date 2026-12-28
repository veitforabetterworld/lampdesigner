T=$(mktemp -d /var/tmp/mapx.XXXX); trap 'rm -rf "$T"' EXIT; cd $T
uname -m; nproc; uptime; df -h /var/tmp | tail -1
V=$(curl -sfLI -o /dev/null -w '%{url_effective}' https://github.com/protomaps/go-pmtiles/releases/latest); V=${V##*/v}; echo "go-pmtiles $V"
curl -sfL -m 40 https://github.com/protomaps/go-pmtiles/releases/download/v$V/go-pmtiles_${V}_Linux_arm64.tar.gz | tar xz pmtiles || echo "kein pmtiles"
curl -sf -m 60 -o idx.json https://download.geofabrik.de/index-v1.json; ls -la idx.json
curl -sf -m 20 https://btrfs.openfreemap.com/files.txt | grep 'areas/planet/.*tiles.pmtiles' | tail -3
U=$(curl -sf -m 20 https://btrfs.openfreemap.com/files.txt | grep -o 'areas/planet/.*tiles.pmtiles$' | sort | tail -1); echo "URL $U"
for r in saarland hessen; do
 python3 - $r <<'P'
import json,sys
d=json.load(open('idx.json')); f=[x for x in d['features'] if x['properties']['id']==sys.argv[1]][0]
json.dump({'type':'Feature','properties':{},'geometry':f['geometry']},open(sys.argv[1]+'.geojson','w'))
P
 S=$(date +%s); nice timeout 80 ./pmtiles extract https://btrfs.openfreemap.com/$U $r.pmtiles --region=$r.geojson --download-threads=4 2>&1 | tr '\r' '\n' | grep -v % | tail -6; echo "$r $(( $(date +%s)-S )) s $(stat -c %s $r.pmtiles 2>/dev/null)"
done
./pmtiles show saarland.pmtiles 2>&1 | head -30
echo IDX; python3 - <<'P'
import json,gzip,base64
d=json.load(open('idx.json')); r=[]
def pts(c):
  return sum(map(pts,c)) if isinstance(c[0],list) else 1
for f in d['features']:
  p=f['properties']; r.append([p['id'],p.get('parent'),p['name'],p.get('iso3166-1:alpha2'),p.get('iso3166-2'),pts(f['geometry']['coordinates'])])
s=base64.b64encode(gzip.compress(json.dumps(r).encode())).decode()
for i in range(0,len(s),180): print('X'+s[i:i+180])
P
