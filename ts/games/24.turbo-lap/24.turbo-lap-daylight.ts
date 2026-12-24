interface TurboDaylight {
  at: number;
  elevation: number;
  dusk: number;
  sunColor: number;
  sunPower: number;
  skyLight: number;
  groundLight: number;
  ambient: number;
  reflection: number;
  fog: number;
}

interface TurboDayPlan { hours: readonly TurboDaylight[]; nightFrom: number }

class TurboDayPlans {
  static readonly HAWAII: TurboDayPlan = {
    nightFrom: Infinity,
    hours: [
      { at: 0, elevation: 58, dusk: 0, sunColor: 0xFFF2DF, sunPower: 3.0, skyLight: 0xD8E8FF, groundLight: 0x6F7350, ambient: 0.45, reflection: 0.9, fog: 0xBCD0E4 },
      { at: 0.46, elevation: 44, dusk: 0.04, sunColor: 0xFFEFD6, sunPower: 3.0, skyLight: 0xD8E8FF, groundLight: 0x6F7350, ambient: 0.45, reflection: 0.88, fog: 0xBCD0E4 },
      { at: 0.62, elevation: 27, dusk: 0.3, sunColor: 0xFFD9A0, sunPower: 2.9, skyLight: 0xD6DCF2, groundLight: 0x756A4C, ambient: 0.6, reflection: 0.75, fog: 0xCFC9CC },
      { at: 0.78, elevation: 14, dusk: 0.68, sunColor: 0xFFB56A, sunPower: 2.6, skyLight: 0xCDBFE0, groundLight: 0x7A5C48, ambient: 1.0, reflection: 0.52, fog: 0xD8AE9C },
      { at: 0.9, elevation: 6.5, dusk: 0.9, sunColor: 0xFF9750, sunPower: 2.3, skyLight: 0xC4A8D6, groundLight: 0x7C5046, ambient: 1.3, reflection: 0.4, fog: 0xD6937C },
      { at: 1, elevation: 2.3, dusk: 1, sunColor: 0xFF8440, sunPower: 2.1, skyLight: 0xBE9CCF, groundLight: 0x7A4844, ambient: 1.4, reflection: 0.34, fog: 0xCB8070 }
    ]
  };
  static readonly CHINA: TurboDayPlan = {
    nightFrom: 0.5,
    hours: [
      { at: 0, elevation: 50, dusk: 0, sunColor: 0xFFF2DF, sunPower: 3.0, skyLight: 0xD8E8FF, groundLight: 0x7A746A, ambient: 0.45, reflection: 0.9, fog: 0xBCD0E4 },
      { at: 0.2, elevation: 38, dusk: 0.05, sunColor: 0xFFEFD6, sunPower: 3.0, skyLight: 0xD8E8FF, groundLight: 0x7A746A, ambient: 0.45, reflection: 0.88, fog: 0xBCD0E4 },
      { at: 0.29, elevation: 25, dusk: 0.32, sunColor: 0xFFD9A0, sunPower: 2.9, skyLight: 0xD6DCF2, groundLight: 0x756A4C, ambient: 0.6, reflection: 0.75, fog: 0xCFC9CC },
      { at: 0.36, elevation: 14, dusk: 0.7, sunColor: 0xFFB56A, sunPower: 2.6, skyLight: 0xCDBFE0, groundLight: 0x7A5C48, ambient: 1.0, reflection: 0.52, fog: 0xD8AE9C },
      { at: 0.42, elevation: 7, dusk: 0.92, sunColor: 0xFF9750, sunPower: 2.3, skyLight: 0xC4A8D6, groundLight: 0x7C5046, ambient: 1.3, reflection: 0.4, fog: 0xD6937C },
      { at: 0.485, elevation: 3, dusk: 1, sunColor: 0xFF8440, sunPower: 2.1, skyLight: 0xBE9CCF, groundLight: 0x7A4844, ambient: 1.4, reflection: 0.34, fog: 0xCB8070 },
      { at: 0.498, elevation: 2, dusk: 1, sunColor: 0x9DB2FF, sunPower: 0.45, skyLight: 0x6479B0, groundLight: 0x2A2630, ambient: 0.55, reflection: 0.12, fog: 0x1A2238 },
      { at: 1, elevation: 2, dusk: 1, sunColor: 0x9DB2FF, sunPower: 0.45, skyLight: 0x6479B0, groundLight: 0x2A2630, ambient: 0.55, reflection: 0.12, fog: 0x1A2238 }
    ]
  };
  static readonly JAPAN: TurboDayPlan = {
    nightFrom: 0.588,
    hours: [
      { at: 0, elevation: 54, dusk: 0, sunColor: 0xFFF2DF, sunPower: 3.0, skyLight: 0xD8E8FF, groundLight: 0x7A746A, ambient: 0.45, reflection: 0.9, fog: 0xBCD0E4 },
      { at: 0.28, elevation: 40, dusk: 0.04, sunColor: 0xFFEFD6, sunPower: 3.0, skyLight: 0xD8E8FF, groundLight: 0x7A746A, ambient: 0.45, reflection: 0.88, fog: 0xBCD0E4 },
      { at: 0.39, elevation: 25, dusk: 0.32, sunColor: 0xFFD9A0, sunPower: 2.9, skyLight: 0xD6DCF2, groundLight: 0x756A4C, ambient: 0.6, reflection: 0.75, fog: 0xCFC9CC },
      { at: 0.465, elevation: 13, dusk: 0.7, sunColor: 0xFFB56A, sunPower: 2.6, skyLight: 0xCDBFE0, groundLight: 0x7A5C48, ambient: 1.0, reflection: 0.52, fog: 0xD8AE9C },
      { at: 0.53, elevation: 6.5, dusk: 0.92, sunColor: 0xFF9750, sunPower: 2.3, skyLight: 0xC4A8D6, groundLight: 0x7C5046, ambient: 1.3, reflection: 0.4, fog: 0xD6937C },
      { at: 0.574, elevation: 3, dusk: 1, sunColor: 0xFF8440, sunPower: 2.1, skyLight: 0xBE9CCF, groundLight: 0x7A4844, ambient: 1.4, reflection: 0.34, fog: 0xCB8070 },
      { at: 0.586, elevation: 2, dusk: 1, sunColor: 0x9DB2FF, sunPower: 0.45, skyLight: 0x6479B0, groundLight: 0x2A2630, ambient: 0.55, reflection: 0.12, fog: 0x1A2238 },
      { at: 1, elevation: 2, dusk: 1, sunColor: 0x9DB2FF, sunPower: 0.45, skyLight: 0x6479B0, groundLight: 0x2A2630, ambient: 0.55, reflection: 0.12, fog: 0x1A2238 }
    ]
  };
}
