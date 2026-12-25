import live2d as l, glfw, os
from OpenGL.GL import glViewport, glReadPixels, GL_RGB, GL_UNSIGNED_BYTE
from PIL import Image

assert glfw.init()
glfw.window_hint(glfw.VISIBLE, False)
w, h = 760, 860
window = glfw.create_window(w, h, "MIORI validation", None, None)
assert window
glfw.make_context_current(window)
l.init()
l.glInit()
model = l.Model()
model.LoadModelJson(os.path.abspath("MIORI-Live2D/Miori.model3.json"))
model.Resize(w, h)
glViewport(0, 0, w, h)
for name, params in [
    ("neutral", {}),
    ("step", {"StepL": 1, "ArmR": 1, "ArmL": -1}),
    ("sit", {"Sit": 1, "AngleY": -8}),
    ("talk", {"AngleZ": 19, "MouthOpenY": 1, "EyeLOpen": 0, "AngleX": 16, "ArmL": 1}),
]:
    l.clearBuffer(0.105, 0.08, 0.19, 1)
    model.Update(0)
    for i in range(len(model.GetParamIds())):
        model.SetParamByIndex(i, model.GetParamDefaultByIndex(i))
    for key, val in params.items():
        model.SetParamById("Param" + key, val)
    model.Draw()
    pixels = glReadPixels(0, 0, w, h, GL_RGB, GL_UNSIGNED_BYTE)
    Image.frombytes("RGB", (w, h), pixels, "raw", "RGB", 0, -1).save(
        "rig-" + name + ".png"
    )
del model
l.glRelease()
l.dispose()
glfw.terminate()
