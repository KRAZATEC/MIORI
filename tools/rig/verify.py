import live2d as l, os, json, numpy as np, glfw

assert glfw.init()
glfw.window_hint(glfw.VISIBLE, False)
window = glfw.create_window(320, 320, "MIORI fixture", None, None)
assert window
glfw.make_context_current(window)
l.init()
l.glInit()
m = l.Model()
m.LoadModelJson(os.path.abspath("MIORI-Live2D/Miori.model3.json"))
m.Resize(320, 320)
pose = json.load(open("apps/desktop/public/pose.json"))
groups = json.load(open("tools/rig/indices.json"))
lookup = np.array([k for group in groups for k in group])
assert len(m.GetParamIds()) == len(pose["weights"]) == 21
assert len(m.GetDrawableIds()) == len(groups)


def render():
    l.clearBuffer(0, 0, 0, 0)
    m.Draw()
    return np.array(
        [v for i in range(len(groups)) for v in m.GetDrawableVertices(i)]
    ).reshape(-1, 2) * [1312, -1312] + [599.5, 656]


default = np.array(pose["xy"], dtype=float).reshape(-1, 2)
errors = []
for i, param in enumerate(m.GetParamIds()):
    m.Update(0)
    for j in range(21):
        m.SetParamByIndex(j, m.GetParamDefaultByIndex(j))
    target = (
        m.GetParamMinByIndex(i)
        if m.GetParamDefaultByIndex(i) == 1
        else m.GetParamMaxByIndex(i)
    )
    m.SetParamByIndex(i, target)
    expected = default.copy()
    for index, x, y in np.array(pose["weights"][i]).reshape(-1, 3):
        expected[int(index) // 2] += np.array([x, y]) * (-1 if target == 0 else 1)
    actual = render()
    error = np.max(abs(actual - expected[lookup]))
    print(param, round(error, 4), flush=True)
    errors.append(error)
assert max(errors) < 0.01
print("All control targets verified")
del m
l.glRelease()
l.dispose()
glfw.terminate()
