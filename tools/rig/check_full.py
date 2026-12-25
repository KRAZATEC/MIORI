from pathlib import Path
import json
import glfw
import live2d as l
from OpenGL.GL import glViewport, glReadPixels, GL_RGB, GL_UNSIGNED_BYTE
from PIL import Image

root=Path("MIORI-FullBody")
assert glfw.init()
glfw.window_hint(glfw.VISIBLE,False)
w,h=450,745
win=glfw.create_window(w,h,"MIORI pet fixture",None,None)
assert win
glfw.make_context_current(win)
l.init()
l.glInit()
m=l.Model()
m.LoadModelJson(str((root/"Full.model3.json").resolve()))
m.Resize(w,h)
glViewport(0,0,w,h)
assert len(m.GetParamIds())==17
assert len(m.GetDrawableIds())==13
poses=set()
for path in root.glob("*.motion3.json"):
    motion=json.loads(path.read_text())
    assert len(motion["Curves"])==17
    n=motion["Meta"]["TotalSegmentCount"]//17
    for i in [0,5,n//2,n]:
        m.Update(0)
        l.clearBuffer(.12,.1,.18,1)
        for c in motion["Curves"]:
            assert len(c["Segments"])==2+3*n
            assert c["Id"] in m.GetParamIds()
            m.SetParamById(c["Id"],c["Segments"][3*i+1])
        m.Draw()
        pixels=glReadPixels(0,0,w,h,GL_RGB,GL_UNSIGNED_BYTE)
        if i==5:
            poses.add(pixels)
            Image.frombytes("RGB",(w,h),pixels,"raw","RGB",0,-1).save("full-"+path.name.split(".")[0]+".png")
assert len(poses)>=7
print("Layered rig and eight motion targets passed")
del m
l.glRelease()
l.dispose()
glfw.terminate()
