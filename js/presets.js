export const RAMPS = {
  standard: " .:-=+*#%@",
  dense: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  blocks: " ░▒▓█",
  braille: " ⠁⠃⠇⠏⠟⠿⡿⣿",
  binary: " 01"
};

export const DEFAULT_SETTINGS = {
  presetId: "trueColor",
  rampMode: "standard",
  customText: "CODE ART ",
  cols: 110,
  enhance: true,
  edge: false,
  invert: false,
  glow: false,
  contrast: 1.2,
  brightness: 0,
  gamma: 1.0,
  aspectRatio: "original",
  fitMode: "contain",
  animStyle: "typing",
  animDuration: 4500,
  videoFormat: "auto",
  windowFrame: true,
  lineNumbers: false,
  frameTitle: "portrait.py",
  watermarkText: "",
  bgColor: "#070709",
  fgColor: "#e4e4e7",
  colorMode: "truecolor"
};

export const PRESETS = [
  {
    id: "trueColor",
    name: "True Color",
    patch: {
      rampMode: "standard",
      colorMode: "truecolor",
      bgColor: "#070709",
      fgColor: "#e4e4e7",
      enhance: true,
      edge: false,
      glow: false,
      contrast: 1.25,
      brightness: 5,
      gamma: 1.0,
      frameTitle: "portrait.py"
    }
  },
  {
    id: "classic",
    name: "Classic White",
    patch: {
      rampMode: "standard",
      colorMode: "mono",
      bgColor: "#050507",
      fgColor: "#f4f4f5",
      enhance: true,
      edge: false,
      glow: false,
      contrast: 1.35,
      brightness: 0,
      gamma: 1.0,
      frameTitle: "ascii_art.txt"
    }
  },
  {
    id: "matrix",
    name: "Matrix",
    patch: {
      rampMode: "dense",
      colorMode: "mono",
      bgColor: "#020b04",
      fgColor: "#00ff66",
      enhance: true,
      edge: false,
      glow: true,
      contrast: 1.3,
      brightness: 5,
      gamma: 0.95,
      frameTitle: "matrix_node.sh"
    }
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk",
    patch: {
      rampMode: "standard",
      colorMode: "duotone",
      bgColor: "#070412",
      fgColor: "#22d3ee",
      enhance: true,
      edge: false,
      glow: true,
      contrast: 1.35,
      brightness: 0,
      gamma: 0.95,
      frameTitle: "neon_render.js"
    }
  },
  {
    id: "customWord",
    name: "Word Fill",
    patch: {
      rampMode: "custom",
      colorMode: "truecolor",
      bgColor: "#070709",
      fgColor: "#f4f4f5",
      enhance: true,
      edge: false,
      glow: false,
      contrast: 1.2,
      brightness: 10,
      gamma: 1.0,
      frameTitle: "signature.py"
    }
  },
  {
    id: "brailleArt",
    name: "Braille",
    patch: {
      rampMode: "braille",
      colorMode: "truecolor",
      bgColor: "#070709",
      fgColor: "#e4e4e7",
      enhance: true,
      edge: false,
      glow: false,
      contrast: 1.25,
      brightness: 5,
      gamma: 1.0,
      frameTitle: "braille_hd.rs"
    }
  },
  {
    id: "edgeSketch",
    name: "Edge Sketch",
    patch: {
      rampMode: "standard",
      colorMode: "mono",
      bgColor: "#06080f",
      fgColor: "#38bdf8",
      enhance: false,
      edge: true,
      glow: true,
      contrast: 1.5,
      brightness: 0,
      gamma: 0.9,
      frameTitle: "edges.cpp"
    }
  },
  {
    id: "blocks",
    name: "Blocks",
    patch: {
      rampMode: "blocks",
      colorMode: "truecolor",
      bgColor: "#070709",
      fgColor: "#ffffff",
      enhance: true,
      edge: false,
      glow: false,
      contrast: 1.15,
      brightness: 0,
      gamma: 1.0,
      frameTitle: "mosaic.go"
    }
  }
];

const STORAGE_KEY = "trend_pic_maker_preset_v1";

export function saveCustomPreset(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export function loadCustomPreset() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
