// Where every control sits on the front of each instrument. The pictures of art/plugins/panel-*.webp are drawn from
// these same numbers, so the knobs fall in their seats. Units: a panel of 814 × 1030.
export const PANEL = [814, 1030];

/** knobs: centres; r: radius of the seat; plate: [width, height, distance below]; view: the envelope; acts: the buttons */
export const CABINET = {
  neon: { knobs: [[215, 142], [599, 142], [215, 404], [599, 404]], r: 86, plate: [300, 46, 126], view: [64, 690, 686, 282], acts: 614 },
  grave: { knobs: [[215, 476], [599, 476], [215, 740], [599, 740]], r: 88, plate: [306, 46, 128], view: [62, 58, 690, 276], acts: 948 },
  prisma: { knobs: [[122, 262], [308, 152], [506, 152], [692, 262]], r: 76, plate: [172, 74, 128], view: [56, 520, 702, 306], acts: 918 },
  pliegue: { knobs: [[122, 144], [312, 246], [502, 144], [692, 246]], r: 78, plate: [176, 74, 130], view: [60, 510, 694, 308], acts: 918 },
  madera: { knobs: [[122, 176], [312, 176], [502, 176], [692, 176]], r: 76, plate: [166, 74, 132], view: [64, 580, 686, 290], acts: 948 },
  valvula: { knobs: [[122, 562], [312, 562], [502, 562], [692, 562]], r: 76, plate: [172, 74, 132], view: [72, 74, 670, 300], acts: 868 },
  cuerda: { knobs: [[232, 152], [582, 152], [232, 430], [582, 430]], r: 90, plate: [290, 46, 134], view: [64, 712, 686, 262], acts: 638 },
  niebla: { knobs: [[122, 250], [312, 250], [502, 250], [692, 250]], r: 74, plate: [160, 74, 130], view: [64, 580, 686, 290], acts: 948 },
  clasico: { knobs: [[222, 142], [592, 142], [222, 766], [592, 766]], r: 84, plate: [296, 46, 124], view: [86, 340, 642, 268], acts: 960 },
  garganta: { knobs: [[172, 154], [642, 154], [172, 790], [642, 790]], r: 84, plate: [270, 46, 124], view: [92, 358, 630, 252], acts: 960 },
  operador: { knobs: [[215, 142], [599, 142], [215, 408], [599, 408]], r: 86, plate: [300, 46, 128], view: [64, 682, 686, 306], acts: 612 },
  horizonte: { knobs: [[215, 142], [599, 142], [215, 408], [599, 408]], r: 86, plate: [300, 46, 128], view: [64, 682, 686, 306], acts: 612 },
};
