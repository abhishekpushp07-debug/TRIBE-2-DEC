# P001 session transcripts (verbatim command outputs that were not saved to a log file before pocket W)

These are the exact outputs the builder's shell returned during P001 (2026-12-07). They were copied from the session after the independent check (`/app/test_reports/iteration_25.json`) noted that they had no evidence file.
- The commands ran against spike code that was later deleted in pocket W, so they cannot be re-run as-is.
- Each block is labelled **measured, transcript copied**.

## D. PostgreSQL install
```
$ time (sudo apt-get update -qq && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq postgresql-15 postgresql-client-15)
real	0m12.718s
$ /usr/lib/postgresql/15/bin/postgres --version
postgres (PostgreSQL) 15.20 (Debian 15.20-0+deb12u1)
```

## C. Budget sizes
```
$ du -sh node_modules            # the engine spike workspace (Nest 11, pg, jose, livekit-server-sdk, typescript)
61M	node_modules
$ du -sh node_modules            # the fresh Expo SDK 58 app, after npm install (added 473 packages in 17s)
390M	node_modules
$ du -sh /app/spikes/p001/*      # peak, just before pocket W
392M	/app/spikes/p001/expo-spike
405M	/app/spikes/p001/media
68M	/app/spikes/p001/livekit
61M	/app/spikes/p001/node
46M	/app/spikes/p001/pgzero
```

## H.2 Latency: where the ~40 ms comes from
The shim was started twice more, without `--reload`, on :8007 (h11) and :8008 (httptools; it failed to start because httptools is not installed). Then 100 sequential GETs were timed with httpx:
```
$ /root/.venv/bin/python -c "import importlib.util as u; print('httptools', bool(u.find_spec('httptools')), 'uvloop', bool(u.find_spec('uvloop')))"
httptools False uvloop False
127.0.0.1:8001/api/health (41.07, 404)          # legacy FastAPI under the platform's --reload: p50 ms, status
127.0.0.1:8001/api/v1/flags (42.0, 200)
127.0.0.1:8007/api/health (1.01, 200)           # the same shim, no --reload: p50 ms (proxied to NestJS)
```
An earlier isolation run under `--reload` (:8005):
```
nest child 8006 direct (0.3, 200)
shim non-proxied 404 (41.0, 404)                # the shim's own 404, nothing proxied: the delay is uvicorn --reload, not the proxy
async httpx -> 8006 0.52
```
Note: the direct-NestJS p50 was 0.42, 0.36 and 0.32 ms in three separate runs. `shim-latency.txt` holds the last run (0.32 ms).

## I. Expo export
```
$ cat expo-spike/package.json | head -30        (excerpt of the output)
    "expo": "~58.1.1",
    "expo-status-bar": "~58.0.5",
    "react": "19.3.0",
    "react-native": "0.88.1",
$ file node_modules/hermes-compiler/hermesc/linux64-bin/hermesc
node_modules/hermes-compiler/hermesc/linux64-bin/hermesc: ELF 64-bit LSB executable, x86-64, version 1 (SYSV), statically linked, BuildID[sha1]=0a36c84b9554a8886501d3e8be32dc73ae45accf, for GNU/Linux 3.2.0, stripped
$ ls node_modules/hermes-compiler/hermesc/
linux64-bin
osx-bin
win64-bin
$ uname -m
aarch64
$ time npx expo export --platform android --no-bytecode --output-dir dist-android   # run 1, then run 2
real	0m6.555s
rc=0
real	0m1.158s
rc=0
$ du -sb dist-android
980755	dist-android
$ find dist-android -type f | xargs ls -l | awk '{print $5, $9}' | sort -n | tail -5
149 dist-android/metadata.json
960126 dist-android/_expo/static/js/android/index-a2abfdab50e5552ed2233da222175ffb.js
$ gzip -9 -c <bundle> | wc -c
240908
$ grep -c "127.0.0.1:8002" <bundle>          # EXPO_PUBLIC_API_URL was inlined
1
```

## K. The synthetic clip and the upload timing
```
$ time ffmpeg … testsrc2=size=1080x1920:rate=30:duration=60 … sine=frequency=440 … source.mp4
real	0m8.588s
$ ls -l source.mp4 | awk '{print $5}'
46149625
$ ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate:format=duration -of compact source.mp4
stream|codec_name=h264|width=1080|height=1920|r_frame_rate=30/1
stream|codec_name=aac|r_frame_rate=0/0
format|duration=60.000000
$ sha256sum source.mp4 | cut -c1-16
435aed240625157c
$ time node edge/upload-client.mjs           # the 5 runs × 5 interruptions (output in upload-resume.json)
real	0m2.614s
```

## L. FFmpeg install and HLS output
```
$ time apt-get install -y -qq ffmpeg
real	0m10.642s
$ ffmpeg -version | head -1
ffmpeg version 5.1.9-0+deb12u1 Copyright (c) 2000-2026 the FFmpeg developers
$ cat private/hls-run3/master.m3u8
#EXTM3U
#EXT-X-VERSION:6
#EXT-X-STREAM-INF:BANDWIDTH=5640800,RESOLUTION=1080x1920,CODECS="avc1.640028,mp4a.40.2"
v1080p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=1460800,RESOLUTION=540x960,CODECS="avc1.64001f,mp4a.40.2"
v540p/index.m3u8
$ du -sb private/hls-run3/v1080p private/hls-run3/v540p     # after the FIRST packaging pass (the untimed loop)
38647176	private/hls-run3/v1080p
10298472	private/hls-run3/v540p
$ ls private/hls-run3/v540p | wc -l          # 15 segments + index.m3u8
16
$ du -sb private/hls-run3 | cut -f1; find private/hls-run3 -name "*.ts" | wc -l     # after the TIMED runs overwrote run3
48923468
30
$ head -8 private/hls-run3/v540p/index.m3u8
#EXTM3U
#EXT-X-VERSION:6
#EXT-X-TARGETDURATION:4
#EXT-X-MEDIA-SEQUENCE:0
#EXT-X-PLAYLIST-TYPE:VOD
#EXT-X-INDEPENDENT-SEGMENTS
#EXT-X-KEY:METHOD=AES-128,URI="/keys/clip1/k.key",IV=0x00000000000000000000000000000000
#EXTINF:4.000000,
```

## M. Playback: the decode through the edge, and the edge counter
```
$ ffmpeg -headers 'x-spike-subject: subject-a' -allowed_extensions ALL -i "http://127.0.0.1:8004/hls/clip1/master.m3u8?t=<token>" -map 0:v:0 -t 8 -f null -
ffmpeg decode of the protected stream rc=0
$ curl -s http://127.0.0.1:8004/stats
{"refused":500,"refused_bytes":0}
```

## O. LiveKit
```
latest tag: v1.13.11                          # from the GitHub releases API
$ ls -l lk.tgz | awk '{print $5}'
17559890
$ tar xzf lk.tgz && ls -l
-rwxr-xr-x 1 1001 1001 53346464 Oct 25 09:51 livekit-server
$ ./livekit-server --version
livekit-server version 1.13.11
livekit first http answer: 73 ms
OK 200
$ ps -o rss= -C livekit-server | head -1      # KB, about 1 s after start (coldstart.txt has 70 MB later)
47388
starting LiveKit server	{"portHttp": 7880
"rtc.portUDP": {"Start":7882
```

## F. Package versions in the engine spike
```
$ node -e "for (const p of ['@nestjs/core','pg','jose','livekit-server-sdk','typescript']) console.log(p, require(p+'/package.json').version)"
@nestjs/core 11.2.12
pg 8.23.1
jose 6.3.0
(livekit-server-sdk: ERR_PACKAGE_PATH_NOT_EXPORTED for ./package.json; it was installed and used in §O)
```

## H.2 The two earlier direct-NestJS latency runs (before the shim fixes)
```
$ /root/.venv/bin/python /app/spikes/p001/lat.py      # run 1
direct nest :8002 p50_ms,p95_ms = (0.42, 0.64)
via shim :8005 p50_ms,p95_ms = (42.99, 43.23)
$ /root/.venv/bin/python /app/spikes/p001/lat.py      # run 2 (shim with a buffered request body)
direct nest :8002 p50_ms,p95_ms = (0.36, 0.51)
via shim :8005 p50_ms,p95_ms = (43.0, 44.03)
```

## O. LiveKit listening sockets
```
$ ss -ltnp | …                                    # excerpt
*:7881 livekit-server
127.0.0.1:7880 livekit-server
```
