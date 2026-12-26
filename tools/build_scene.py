"""Generate the Cocos Creator 3.8 scene file for the prototype.

The scene only carries the Canvas + UI camera + GameRoot component.
All 3D / UI content is created at runtime by GameRoot.ts, which keeps the
scene file tiny and lets the game bootstrap cleanly from a fresh import.
"""
from __future__ import annotations

import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCENE_PATH = os.path.join(ROOT, "assets", "scenes", "main.scene")
SCENE_META = SCENE_PATH + ".meta"
SCRIPT_META = os.path.join(ROOT, "assets", "scripts", "GameRoot.ts.meta")

SCENE_UUID = "b6f1c2d3-4e5f-4a6b-8c7d-9e0f1a2b3c4d"
SCRIPT_UUID = "7e3c1a58-2d4b-4c9e-9a61-5b8f0d2c4a17"
BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"


def compress_uuid(uuid: str, head_len: int = 5) -> str:
    clean = uuid.replace("-", "")
    head, body = clean[:head_len], clean[head_len:]
    out = []
    for i in range(0, len(body), 3):
        value = int(body[i:i + 3], 16)
        out.append(BASE64[value >> 6] + BASE64[value & 0x3F])
    return head + "".join(out)


def vec3(x=0, y=0, z=0):
    return {"__type__": "cc.Vec3", "x": x, "y": y, "z": z}


def quat(x=0, y=0, z=0, w=1):
    return {"__type__": "cc.Quat", "x": x, "y": y, "z": z, "w": w}


def color(r, g, b, a=255):
    return {"__type__": "cc.Color", "r": r, "g": g, "b": b, "a": a}


def node(name, parent_id, children, components, layer=33554432, pos=None, node_id=""):
    return {
        "__type__": "cc.Node",
        "_name": name,
        "_objFlags": 0,
        "_parent": {"__id__": parent_id} if parent_id is not None else None,
        "_children": [{"__id__": i} for i in children],
        "_active": True,
        "_components": [{"__id__": i} for i in components],
        "_prefab": None,
        "_lpos": pos or vec3(),
        "_lrot": quat(),
        "_lscale": vec3(1, 1, 1),
        "_layer": layer,
        "_euler": vec3(),
        "_id": node_id,
    }


def build_scene():
    data = []

    def add(obj):
        data.append(obj)
        return len(data) - 1

    add({  # 0 SceneAsset
        "__type__": "cc.SceneAsset",
        "_name": "main",
        "_objFlags": 0,
        "_native": "",
        "scene": {"__id__": 1},
        "asyncLoadAssets": False,
    })
    add({  # 1 Scene
        "__type__": "cc.Scene",
        "_name": "main",
        "_objFlags": 0,
        "_parent": None,
        "_children": [{"__id__": 2}],
        "_active": True,
        "_components": [],
        "_prefab": None,
        "autoReleaseAssets": False,
        "_globals": {"__id__": 9},
        "_id": SCENE_UUID,
    })
    add(node("Canvas", 1, [3], [5, 6, 7, 8], pos=vec3(540, 960, 0), node_id="emberCanvasNode01"))  # 2
    add(node("Camera", 2, [], [4], layer=1073741824, pos=vec3(0, 0, 0), node_id="emberUiCameraNode1"))  # 3
    add({  # 4 Camera (UI)
        "__type__": "cc.Camera",
        "_name": "",
        "_objFlags": 0,
        "node": {"__id__": 3},
        "_enabled": True,
        "__prefab": None,
        "_projection": 0,
        "_priority": 1073741824,
        "_fov": 45,
        "_fovAxis": 0,
        "_orthoHeight": 960,
        "_near": 1,
        "_far": 2000,
        "_color": color(0, 0, 0, 0),
        "_depth": 1,
        "_stencil": 0,
        "_clearFlags": 6,
        "_rect": {"__type__": "cc.Rect", "x": 0, "y": 0, "width": 1, "height": 1},
        "_aperture": 19,
        "_shutter": 7,
        "_iso": 0,
        "_screenScale": 1,
        "_visibility": 41943040,
        "_targetTexture": None,
        "_id": "emberUiCameraComp01",
    })
    add({  # 5 UITransform
        "__type__": "cc.UITransform",
        "_name": "",
        "_objFlags": 0,
        "node": {"__id__": 2},
        "_enabled": True,
        "__prefab": None,
        "_contentSize": {"__type__": "cc.Size", "width": 1080, "height": 1920},
        "_anchorPoint": {"__type__": "cc.Vec2", "x": 0.5, "y": 0.5},
        "_id": "emberCanvasUiTrans1",
    })
    add({  # 6 Canvas
        "__type__": "cc.Canvas",
        "_name": "",
        "_objFlags": 0,
        "node": {"__id__": 2},
        "_enabled": True,
        "__prefab": None,
        "_cameraComponent": {"__id__": 4},
        "_alignCanvasWithScreen": True,
        "_id": "emberCanvasComp0001",
    })
    add({  # 7 Widget
        "__type__": "cc.Widget",
        "_name": "",
        "_objFlags": 0,
        "node": {"__id__": 2},
        "_enabled": True,
        "__prefab": None,
        "_alignFlags": 45,
        "_target": None,
        "_left": 0,
        "_right": 0,
        "_top": 0,
        "_bottom": 0,
        "_horizontalCenter": 0,
        "_verticalCenter": 0,
        "_isAbsLeft": True,
        "_isAbsRight": True,
        "_isAbsTop": True,
        "_isAbsBottom": True,
        "_isAbsHorizontalCenter": True,
        "_isAbsVerticalCenter": True,
        "_originalWidth": 0,
        "_originalHeight": 0,
        "_alignMode": 2,
        "_lockFlags": 0,
        "_id": "emberCanvasWidget01",
    })
    add({  # 8 GameRoot component
        "__type__": compress_uuid(SCRIPT_UUID),
        "_name": "",
        "_objFlags": 0,
        "node": {"__id__": 2},
        "_enabled": True,
        "__prefab": None,
        "_id": "emberGameRootComp1",
    })
    # Scene globals (9..)
    add({  # 9
        "__type__": "cc.SceneGlobals",
        "ambient": {"__id__": 10},
        "shadows": {"__id__": 11},
        "_skybox": {"__id__": 12},
        "fog": {"__id__": 13},
        "octree": {"__id__": 14},
        "skin": {"__id__": 15},
    })
    add({  # 10 AmbientInfo
        "__type__": "cc.AmbientInfo",
        "_skyColor": {"__type__": "cc.Vec4", "x": 0.18, "y": 0.25, "z": 0.33, "w": 1},
        "_skyIllum": 0.65,
        "_groundAlbedo": {"__type__": "cc.Vec4", "x": 0.22, "y": 0.18, "z": 0.15, "w": 1},
    })
    add({  # 11 ShadowsInfo
        "__type__": "cc.ShadowsInfo",
        "_type": 0,
        "_enabled": False,
        "_normal": vec3(0, 1, 0),
        "_distance": 0,
        "_shadowColor": color(0, 0, 0, 80),
        "_autoAdapt": True,
        "_pcf": 0,
        "_bias": 0.00001,
        "_normalBias": 0,
    })
    add({  # 12 SkyboxInfo
        "__type__": "cc.SkyboxInfo",
        "_envmap": None,
        "_isRGBE": False,
        "_enabled": False,
        "_useIBL": False,
    })
    add({  # 13 FogInfo
        "__type__": "cc.FogInfo",
        "_type": 0,
        "_fogColor": color(8, 22, 28, 255),
        "_enabled": False,
        "_fogDensity": 0.02,
        "_fogStart": 30,
        "_fogEnd": 90,
        "_fogAtten": 5,
        "_fogTop": 1.5,
        "_fogRange": 1.2,
        "_accurate": False,
    })
    add({  # 14 OctreeInfo
        "__type__": "cc.OctreeInfo",
        "_enabled": False,
        "_minPos": vec3(-1024, -1024, -1024),
        "_maxPos": vec3(1024, 1024, 1024),
        "_depth": 8,
    })
    add({  # 15 SkinInfo
        "__type__": "cc.SkinInfo",
        "_enabled": False,
        "_blurRadius": 0.01,
        "_sssIntensity": 3,
    })
    return data


def main():
    os.makedirs(os.path.dirname(SCENE_PATH), exist_ok=True)
    os.makedirs(os.path.dirname(SCRIPT_META), exist_ok=True)
    with open(SCENE_PATH, "w", encoding="utf-8") as f:
        json.dump(build_scene(), f, ensure_ascii=False, indent=2)
    with open(SCENE_META, "w", encoding="utf-8") as f:
        json.dump({
            "ver": "1.1.27",
            "importer": "scene",
            "imported": True,
            "uuid": SCENE_UUID,
            "files": [".json"],
            "subMetas": {},
            "userData": {},
        }, f, indent=2)
    if not os.path.exists(SCRIPT_META):
        with open(SCRIPT_META, "w", encoding="utf-8") as f:
            json.dump({
                "ver": "4.0.23",
                "importer": "typescript",
                "imported": True,
                "uuid": SCRIPT_UUID,
                "files": [],
                "subMetas": {},
                "userData": {},
            }, f, indent=2)
    print("scene written:", SCENE_PATH)
    print("component type:", compress_uuid(SCRIPT_UUID))


if __name__ == "__main__":
    main()
