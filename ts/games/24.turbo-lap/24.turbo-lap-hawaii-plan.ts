interface TurboLandFrame { x: number; z: number; width: number; depth: number; cell: number }

class TurboHawaiiPlan {
  static readonly ISLAND: TurboLandFrame = { x: -900, z: -480, width: 1700, depth: 1320, cell: 8 };
  static readonly FAR: TurboLandFrame = { x: 1300, z: -1500, width: 1150, depth: 2550, cell: 25 };
  static readonly SEA_LEVEL = 0;
  static readonly ROAD_SINK = 0.8;
  static readonly DRY_SLOPE = { x: -430, z: 330, from: 210, to: 380 };
  static readonly STREETS: readonly number[][][] = [
    [[-325, 470], [-270, 462], [-205, 460], [-140, 464], [-92, 455]],
    [[-300, 418], [-235, 406], [-165, 407], [-105, 414], [-72, 408]],
    [[-262, 364], [-190, 352], [-120, 356], [-70, 366]],
    [[-190, 352], [-196, 380], [-203, 407], [-214, 434], [-205, 460]],
    [[-105, 414], [-98, 435], [-92, 455]]
  ];
  static readonly HOTEL_TERRACE = { x0: -455, x1: -105, z0: 488, z1: 578, height: 4.4 };
  static readonly FALLS = { x: 138, z: 452, radius: 38, faceX: -0.9, faceZ: 0.436, top: 74, poolX: 91, poolZ: 475, poolRadius: 11, poolHeight: 19 };
  static readonly LIGHTHOUSE = { x: 578, z: 352, height: 84, radius: 15 };
  static readonly CAVE = { from: [238, 476], to: [330, 519] };
  static readonly ARCH = [446, 40];
}
