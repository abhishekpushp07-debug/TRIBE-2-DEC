# Diagnostic: sniff loopback for HTTP requests to NestJS :8002 and print the x-forwarded-for header the shim forwards
import socket, struct, sys, time, re
s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.ntohs(0x0003))
s.bind(("lo", 0))
end = time.time() + float(sys.argv[1] if len(sys.argv) > 1 else 15)
s.settimeout(1)
while time.time() < end:
    try:
        pkt = s.recv(65535)
    except socket.timeout:
        continue
    if len(pkt) < 54 or pkt[12:14] != b"\x08\x00":
        continue
    ihl = (pkt[14] & 0xF) * 4
    if pkt[23] != 6:
        continue
    t = 14 + ihl
    dport = struct.unpack("!H", pkt[t + 2:t + 4])[0]
    if dport != 8002:
        continue
    off = ((pkt[t + 12] >> 4) * 4)
    data = pkt[t + off:]
    m = re.search(rb"(?im)^x-forwarded-for: *(.*)\r$", data)
    if data.startswith(b"GET /api/health") and m:
        print(m.group(1).decode(errors="replace"), flush=True)
