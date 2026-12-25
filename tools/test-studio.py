"""Isolated VTube Studio protocol fixture. Never connects to the user's Studio."""
import base64,hashlib,json,socket,subprocess,tempfile,pathlib,os
with socket.socket() as server,tempfile.TemporaryDirectory() as tmp:
    server.bind(("127.0.0.1",0))
    server.settimeout(12)
    server.listen()
    root=pathlib.Path(tmp)
    text=pathlib.Path("tools/Studio.cs").read_text(encoding="utf-8-sig")
    (root/"Test.cs").write_text(text.replace(":8001",":"+str(server.getsockname()[1]))+"\nclass MainClass {static int Main(){return Studio.Run();}}")
    exe=str(root/"Test.exe")
    subprocess.run([os.environ["windir"]+r"\Microsoft.NET\Framework64\v4.0.30319\csc.exe","/nologo","/reference:System.Web.Extensions.dll","/out:"+exe,str(root/"Test.cs")],check=True)
    for deny in (True,False):
        with subprocess.Popen([exe],stdin=subprocess.PIPE,stdout=subprocess.PIPE) as p:
            p.stdin.write(b"Speaking 75\nResting 0\n")
            p.stdin.close()
            client,_=server.accept()
            with client,client.makefile("rb") as f:
                client.settimeout(8)
                key=None
                while line:=f.readline():
                    if line==b"\r\n":break
                    if line.lower().startswith(b"sec-websocket-key:"):key=line.split(b":")[1].strip()
                response=base64.b64encode(hashlib.sha1(key+b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest())
                client.sendall(b"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "+response+b"\r\n\r\n")
                for i,name in enumerate(["AuthenticationToken","Authentication","CurrentModel","InjectParameterData","InjectParameterData"]):
                    op,n=f.read(2)
                    assert op==129 and n&128
                    n &= 127
                    if n==126:n=int.from_bytes(f.read(2),"big")
                    mask=f.read(4)
                    req=json.loads(bytes(v^mask[j%4] for j,v in enumerate(f.read(n))))
                    assert req["messageType"]==name+"Request"
                    if i==1:assert req["data"]["authenticationToken"]=="fixture"
                    if i>=3:
                        params={v["id"]:v["value"] for v in req["data"]["parameterValues"]}
                        assert params["MouthOpen"]==(.75 if i==3 else 0)
                        if i==4:assert params["EyeOpenLeft"]==0
                    data=[{"authenticationToken":"fixture"},{"authenticated":not deny},{"modelLoaded":True},{},{}][i]
                    raw=json.dumps(dict(requestID=req["requestID"],messageType=name+"Response",data=data)).encode()
                    client.sendall(b"\x81"+(bytes([len(raw)]) if len(raw)<126 else b"\x7e"+len(raw).to_bytes(2,"big"))+raw)
                    if deny and i==1:break
                assert p.wait(timeout=10)==(3 if deny else 0)
                assert p.stdout.read().strip()==(b"" if deny else b"ready")
print("Studio denial, authentication, model check and two poses passed")
