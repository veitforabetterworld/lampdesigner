exec 2>&1; cd /var/lib/docker/volumes
# Volumes mit nicht eindeutig als Test benannten Datenbanken: Größe, Entstehung, letzte Änderung, Lebensdauer
for v in $(docker volume ls -qf dangling=true); do g=$(ls -d $v/_data/global $v/_data/*/docker/global 2>/dev/null | head -1); [ -n "$g" ] || { echo "ohne-PG $(du -sk $v/_data | cut -f1)K dateien=$(find $v/_data -type f | wc -l) $(find $v/_data -type f | head -2 | xargs -r -n1 basename | tr '\n' ',')"; continue; }
n=$(strings -n 3 $g/1262 | grep -E '^[a-z_][a-z0-9_-]+$' | grep -vE '^(postgres|template)' | sort -u | tr '\n' ','); c=$(stat -c %W $v); m=$(stat -c %Y $g/pg_control); echo "${n:0:40} lebte=$(( (m-c)/60 ))min $(date -d @$c +%m-%d) $(du -sm $v | cut -f1)MB"; done > /tmp/v
awk '{split($2,a,"[=m]"); k=$1; if($1!="ohne-PG"){c[k]++; if(a[2]>x[k])x[k]=a[2]; if(!(k in f)||$3<f[k])f[k]=$3; s=$4+0; if(s>z[k])z[k]=s}} END{for(k in c) print c[k], k, "längste Lebensdauer", x[k], "min, ältestes", f[k], "größtes", z[k], "MB"}' /tmp/v | sort -rn
grep ohne-PG /tmp/v | sort | uniq -c; rm /tmp/v
