// Runtime registrations exported from the two rig.json files.
window.RIGS = {
  "tima": {
    "version": 1,
    "id": "tima",
    "heightPx": 630,
    "footBaselinePx": 636,
    "rootPosition": [
      233,
      369
    ],
    "parts": {
      "pelvis": {
        "file": "pelvis.png",
        "size": [
          111,
          84
        ],
        "pivot": [
          50,
          28
        ],
        "parent": null,
        "attach": null,
        "rotationDeg": 0,
        "drawOrder": 6
      },
      "torso": {
        "file": "torso.png",
        "size": [
          117,
          192
        ],
        "pivot": [
          61,
          179
        ],
        "parent": "pelvis",
        "attach": [
          48,
          12
        ],
        "rotationDeg": 0,
        "drawOrder": 7
      },
      "head": {
        "file": "head_neutral.png",
        "size": [
          164,
          199
        ],
        "pivot": [
          83,
          179
        ],
        "parent": "torso",
        "attach": [
          65,
          6
        ],
        "rotationDeg": 0,
        "drawOrder": 8,
        "variants": {
          "head_sly": {
            "file": "head_sly.png",
            "size": [
              164,
              199
            ],
            "pivot": [
              83,
              179
            ]
          },
          "head_scared": {
            "file": "head_scared.png",
            "size": [
              164,
              199
            ],
            "pivot": [
              83,
              179
            ]
          },
          "head_cheer": {
            "file": "head_cheer.png",
            "size": [
              164,
              199
            ],
            "pivot": [
              83,
              179
            ]
          },
          "head_focus": {
            "file": "head_focus.png",
            "size": [
              164,
              199
            ],
            "pivot": [
              83,
              179
            ]
          },
          "head_blink": {
            "file": "head_blink.png",
            "size": [
              164,
              199
            ],
            "pivot": [
              83,
              179
            ]
          }
        }
      },
      "near_thigh": {
        "file": "thigh.png",
        "size": [
          56,
          152
        ],
        "pivot": [
          29,
          21
        ],
        "parent": "pelvis",
        "attach": [
          43,
          41
        ],
        "rotationDeg": 7.8355,
        "drawOrder": 9
      },
      "near_shin": {
        "file": "shin.png",
        "size": [
          67,
          140
        ],
        "pivot": [
          21,
          20
        ],
        "parent": "near_thigh",
        "attach": [
          29,
          131.0273
        ],
        "rotationDeg": 0.2946,
        "drawOrder": 10
      },
      "near_foot": {
        "file": "foot.png",
        "size": [
          99,
          59
        ],
        "pivot": [
          21,
          15
        ],
        "parent": "near_shin",
        "attach": [
          21,
          126.066
        ],
        "rotationDeg": -8.1301,
        "drawOrder": 11
      },
      "near_upper_arm": {
        "file": "upper_arm.png",
        "size": [
          47,
          130
        ],
        "pivot": [
          24,
          36
        ],
        "parent": "torso",
        "attach": [
          27,
          45
        ],
        "rotationDeg": 12.2005,
        "drawOrder": 12
      },
      "near_forearm": {
        "file": "forearm.png",
        "size": [
          47,
          105
        ],
        "pivot": [
          23,
          12
        ],
        "parent": "near_upper_arm",
        "attach": [
          24,
          111.71
        ],
        "rotationDeg": -12.9078,
        "drawOrder": 13
      },
      "near_hand": {
        "file": "hand_open.png",
        "size": [
          54,
          75
        ],
        "pivot": [
          22,
          11
        ],
        "parent": "near_forearm",
        "attach": [
          23,
          93.0062
        ],
        "rotationDeg": 3.7073,
        "drawOrder": 14,
        "variants": {
          "hand_fist": {
            "file": "hand_fist.png",
            "size": [
              48,
              65
            ],
            "pivot": [
              24,
              10
            ]
          },
          "hand_pinch": {
            "file": "hand_pinch.png",
            "size": [
              51,
              64
            ],
            "pivot": [
              20,
              10
            ]
          },
          "hand_grip": {
            "file": "hand_grip.png",
            "size": [
              54,
              67
            ],
            "pivot": [
              19,
              10
            ]
          }
        }
      },
      "far_thigh": {
        "file": "thigh.png",
        "size": [
          56,
          152
        ],
        "pivot": [
          29,
          21
        ],
        "parent": "pelvis",
        "attach": [
          76,
          37
        ],
        "rotationDeg": 2.1211,
        "drawOrder": 3,
        "shade": 0.83
      },
      "far_shin": {
        "file": "shin.png",
        "size": [
          67,
          140
        ],
        "pivot": [
          21,
          20
        ],
        "parent": "far_thigh",
        "attach": [
          29,
          131.0273
        ],
        "rotationDeg": -1.0194,
        "drawOrder": 4,
        "shade": 0.83
      },
      "far_foot": {
        "file": "foot.png",
        "size": [
          99,
          59
        ],
        "pivot": [
          21,
          15
        ],
        "parent": "far_shin",
        "attach": [
          21,
          126.066
        ],
        "rotationDeg": -1.1017,
        "drawOrder": 5,
        "shade": 0.83
      },
      "far_upper_arm": {
        "file": "upper_arm.png",
        "size": [
          47,
          130
        ],
        "pivot": [
          24,
          36
        ],
        "parent": "torso",
        "attach": [
          102,
          53
        ],
        "rotationDeg": -2.3215,
        "drawOrder": 0,
        "shade": 0.83
      },
      "far_forearm": {
        "file": "forearm.png",
        "size": [
          47,
          105
        ],
        "pivot": [
          23,
          12
        ],
        "parent": "far_upper_arm",
        "attach": [
          24,
          111.71
        ],
        "rotationDeg": -1.9676,
        "drawOrder": 1,
        "shade": 0.83
      },
      "far_hand": {
        "file": "hand_open.png",
        "size": [
          54,
          75
        ],
        "pivot": [
          22,
          11
        ],
        "parent": "far_forearm",
        "attach": [
          23,
          93.0062
        ],
        "rotationDeg": 7.2892,
        "drawOrder": 2,
        "shade": 0.83,
        "variants": {
          "hand_fist": {
            "file": "hand_fist.png",
            "size": [
              48,
              65
            ],
            "pivot": [
              24,
              10
            ]
          },
          "hand_pinch": {
            "file": "hand_pinch.png",
            "size": [
              51,
              64
            ],
            "pivot": [
              20,
              10
            ]
          },
          "hand_grip": {
            "file": "hand_grip.png",
            "size": [
              54,
              67
            ],
            "pivot": [
              19,
              10
            ]
          }
        }
      }
    },
    "poses": {
      "idle": {},
      "walk": {
        "near_thigh": {
          "rotationDeg": -31
        },
        "near_shin": {
          "rotationDeg": 16
        },
        "near_foot": {
          "rotationDeg": 15
        },
        "far_thigh": {
          "rotationDeg": 26
        },
        "far_shin": {
          "rotationDeg": -7
        },
        "far_foot": {
          "rotationDeg": -28
        },
        "near_upper_arm": {
          "rotationDeg": 25
        },
        "near_forearm": {
          "rotationDeg": -12
        },
        "near_hand": {
          "rotationDeg": -6
        },
        "far_upper_arm": {
          "rotationDeg": -29
        },
        "far_forearm": {
          "rotationDeg": -20
        },
        "far_hand": {
          "rotationDeg": 8
        }
      },
      "reach": {
        "near_upper_arm": {
          "rotationDeg": -102.2005
        },
        "near_forearm": {
          "rotationDeg": -17
        },
        "near_hand": {
          "rotationDeg": 20,
          "variant": "hand_grip"
        },
        "far_upper_arm": {
          "rotationDeg": 5
        }
      }
    }
  },
  "zhora": {
    "version": 1,
    "id": "zhora",
    "heightPx": 700,
    "footBaselinePx": 709,
    "rootPosition": [
      255,
      458
    ],
    "parts": {
      "pelvis": {
        "file": "pelvis.png",
        "size": [
          188,
          86
        ],
        "pivot": [
          71,
          37
        ],
        "parent": null,
        "attach": null,
        "rotationDeg": 0,
        "drawOrder": 6
      },
      "torso": {
        "file": "torso.png",
        "size": [
          252,
          306
        ],
        "pivot": [
          122,
          289
        ],
        "parent": "pelvis",
        "attach": [
          74,
          18
        ],
        "rotationDeg": 0,
        "drawOrder": 7
      },
      "head": {
        "file": "head_neutral.png",
        "size": [
          191,
          206
        ],
        "pivot": [
          79,
          185
        ],
        "parent": "torso",
        "attach": [
          103,
          35
        ],
        "rotationDeg": 0,
        "drawOrder": 8,
        "variants": {
          "head_chew": {
            "file": "head_chew.png",
            "size": [
              191,
              206
            ],
            "pivot": [
              79,
              185
            ]
          },
          "head_angry": {
            "file": "head_angry.png",
            "size": [
              191,
              206
            ],
            "pivot": [
              79,
              185
            ]
          },
          "head_shout": {
            "file": "head_shout.png",
            "size": [
              191,
              206
            ],
            "pivot": [
              79,
              185
            ]
          },
          "head_shock": {
            "file": "head_shock.png",
            "size": [
              191,
              206
            ],
            "pivot": [
              79,
              185
            ]
          },
          "head_disgust": {
            "file": "head_disgust.png",
            "size": [
              191,
              206
            ],
            "pivot": [
              79,
              185
            ]
          },
          "head_pain": {
            "file": "head_pain.png",
            "size": [
              191,
              206
            ],
            "pivot": [
              79,
              185
            ]
          },
          "head_sheepish": {
            "file": "head_sheepish.png",
            "size": [
              191,
              206
            ],
            "pivot": [
              79,
              185
            ]
          },
          "head_blink": {
            "file": "head_blink.png",
            "size": [
              191,
              206
            ],
            "pivot": [
              79,
              185
            ]
          }
        }
      },
      "near_thigh": {
        "file": "thigh.png",
        "size": [
          113,
          149
        ],
        "pivot": [
          57,
          27
        ],
        "parent": "pelvis",
        "attach": [
          56,
          45
        ],
        "rotationDeg": 14.4898,
        "drawOrder": 9
      },
      "near_shin": {
        "file": "shin.png",
        "size": [
          93,
          133
        ],
        "pivot": [
          48,
          20
        ],
        "parent": "near_thigh",
        "attach": [
          57,
          118.9239
        ],
        "rotationDeg": 0.4417,
        "drawOrder": 10
      },
      "near_foot": {
        "file": "foot.png",
        "size": [
          133,
          85
        ],
        "pivot": [
          42,
          17
        ],
        "parent": "near_shin",
        "attach": [
          48,
          113.145
        ],
        "rotationDeg": -14.9314,
        "drawOrder": 11
      },
      "near_upper_arm": {
        "file": "upper_arm.png",
        "size": [
          108,
          189
        ],
        "pivot": [
          50,
          47
        ],
        "parent": "torso",
        "attach": [
          32,
          65
        ],
        "rotationDeg": 18.1131,
        "drawOrder": 12
      },
      "near_forearm": {
        "file": "forearm.png",
        "size": [
          85,
          153
        ],
        "pivot": [
          42,
          32
        ],
        "parent": "near_upper_arm",
        "attach": [
          50,
          159.5789
        ],
        "rotationDeg": -21.5813,
        "drawOrder": 13
      },
      "near_hand": {
        "file": "hand_fist.png",
        "size": [
          82,
          94
        ],
        "pivot": [
          37,
          21
        ],
        "parent": "near_forearm",
        "attach": [
          42,
          131.1817
        ],
        "rotationDeg": 6.4682,
        "drawOrder": 14,
        "variants": {
          "hand_open": {
            "file": "hand_open.png",
            "size": [
              76,
              111
            ],
            "pivot": [
              29,
              17
            ]
          },
          "hand_pinch": {
            "file": "hand_pinch.png",
            "size": [
              79,
              98
            ],
            "pivot": [
              27,
              17
            ]
          },
          "hand_grip": {
            "file": "hand_grip.png",
            "size": [
              76,
              96
            ],
            "pivot": [
              26,
              16
            ]
          }
        }
      },
      "far_thigh": {
        "file": "thigh.png",
        "size": [
          113,
          149
        ],
        "pivot": [
          57,
          27
        ],
        "parent": "pelvis",
        "attach": [
          120,
          26
        ],
        "rotationDeg": 4.548,
        "drawOrder": 3,
        "shade": 0.79
      },
      "far_shin": {
        "file": "shin.png",
        "size": [
          93,
          133
        ],
        "pivot": [
          48,
          20
        ],
        "parent": "far_thigh",
        "attach": [
          57,
          118.9239
        ],
        "rotationDeg": -5.1776,
        "drawOrder": 4,
        "shade": 0.79
      },
      "far_foot": {
        "file": "foot.png",
        "size": [
          133,
          85
        ],
        "pivot": [
          42,
          17
        ],
        "parent": "far_shin",
        "attach": [
          48,
          113.145
        ],
        "rotationDeg": 0.6296,
        "drawOrder": 5,
        "shade": 0.79
      },
      "far_upper_arm": {
        "file": "upper_arm.png",
        "size": [
          108,
          189
        ],
        "pivot": [
          50,
          47
        ],
        "parent": "torso",
        "attach": [
          192,
          96
        ],
        "rotationDeg": -11.9151,
        "drawOrder": 0,
        "shade": 0.79
      },
      "far_forearm": {
        "file": "forearm.png",
        "size": [
          85,
          153
        ],
        "pivot": [
          42,
          32
        ],
        "parent": "far_upper_arm",
        "attach": [
          50,
          159.5789
        ],
        "rotationDeg": 11.3305,
        "drawOrder": 1,
        "shade": 0.79
      },
      "far_hand": {
        "file": "hand_fist.png",
        "size": [
          82,
          94
        ],
        "pivot": [
          37,
          21
        ],
        "parent": "far_forearm",
        "attach": [
          42,
          131.1817
        ],
        "rotationDeg": 3.5846,
        "drawOrder": 2,
        "shade": 0.79,
        "variants": {
          "hand_open": {
            "file": "hand_open.png",
            "size": [
              76,
              111
            ],
            "pivot": [
              29,
              17
            ]
          },
          "hand_pinch": {
            "file": "hand_pinch.png",
            "size": [
              79,
              98
            ],
            "pivot": [
              27,
              17
            ]
          },
          "hand_grip": {
            "file": "hand_grip.png",
            "size": [
              76,
              96
            ],
            "pivot": [
              26,
              16
            ]
          }
        }
      }
    },
    "poses": {
      "idle": {},
      "walk": {
        "near_thigh": {
          "rotationDeg": -39
        },
        "near_shin": {
          "rotationDeg": 6
        },
        "near_foot": {
          "rotationDeg": 22
        },
        "far_thigh": {
          "rotationDeg": 32
        },
        "far_shin": {
          "rotationDeg": -7
        },
        "far_foot": {
          "rotationDeg": -28
        },
        "near_upper_arm": {
          "rotationDeg": 25
        },
        "near_forearm": {
          "rotationDeg": -12
        },
        "near_hand": {
          "rotationDeg": -6
        },
        "far_upper_arm": {
          "rotationDeg": -29
        },
        "far_forearm": {
          "rotationDeg": -20
        },
        "far_hand": {
          "rotationDeg": 8
        }
      },
      "reach": {
        "near_upper_arm": {
          "rotationDeg": -108.1131
        },
        "near_forearm": {
          "rotationDeg": 0
        },
        "near_hand": {
          "rotationDeg": 20,
          "variant": "hand_grip"
        },
        "far_upper_arm": {
          "rotationDeg": 5
        }
      }
    }
  }
};
