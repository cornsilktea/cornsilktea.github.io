"use strict";
class TurboHawaiiPlan {
}
TurboHawaiiPlan.ISLAND = { x: -900, z: -480, width: 1700, depth: 1320, cell: 8 };
TurboHawaiiPlan.FAR = { x: 1300, z: -1500, width: 1150, depth: 2550, cell: 25 };
TurboHawaiiPlan.SEA_LEVEL = 0;
TurboHawaiiPlan.ROAD_SINK = 0.8;
TurboHawaiiPlan.DRY_SLOPE = { x: -430, z: 330, from: 210, to: 380 };
TurboHawaiiPlan.STREETS = [
    [[-325, 470], [-270, 462], [-205, 460], [-140, 464], [-92, 455]],
    [[-300, 418], [-235, 406], [-165, 407], [-105, 414], [-72, 408]],
    [[-262, 364], [-190, 352], [-120, 356], [-70, 366]],
    [[-190, 352], [-196, 380], [-203, 407], [-214, 434], [-205, 460]],
    [[-105, 414], [-98, 435], [-92, 455]]
];
TurboHawaiiPlan.HOTEL_TERRACE = { x0: -455, x1: -105, z0: 488, z1: 578, height: 4.4 };
TurboHawaiiPlan.FALLS = { x: 138, z: 452, radius: 38, faceX: -0.9, faceZ: 0.436, top: 74, poolX: 91, poolZ: 475, poolRadius: 11, poolHeight: 19 };
TurboHawaiiPlan.LIGHTHOUSE = { x: 578, z: 352, height: 84, radius: 15 };
TurboHawaiiPlan.CAVE = { from: [238, 476], to: [330, 519] };
TurboHawaiiPlan.ARCH = [446, 40];
