/**
 * Zeichnet ein Beispielfoto für die Tour: eine Linde im Park mit einem trockenen Ast in der Krone
 * (passend zum Befund "Totholz"). So braucht die Tour keine Bilddatei im Bundle.
 */

/** Einfacher, reproduzierbarer Zufall, damit das Bild immer gleich aussieht. */
const createRandom = (seed: number) => {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
};

export const drawExampleTreePhoto = (canvas: HTMLCanvasElement, caption: string) => {
  const width = 1280;
  const height = 960;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    return;
  }
  const random = createRandom(20261216);

  // Himmel
  const sky = context.createLinearGradient(0, 0, 0, height * 0.65);
  sky.addColorStop(0, '#8ec5ff');
  sky.addColorStop(1, '#e6f3ff');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  // Wolken
  context.fillStyle = 'rgba(255,255,255,0.85)';
  [
    [180, 140, 60],
    [240, 125, 75],
    [310, 145, 55],
    [930, 95, 50],
    [990, 80, 65],
    [1050, 100, 45],
  ].forEach(([x, y, r]) => {
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  });

  // Hügel und Hintergrundbäume
  context.fillStyle = '#9cc98a';
  context.beginPath();
  context.moveTo(0, 560);
  context.bezierCurveTo(300, 480, 520, 540, 760, 500);
  context.bezierCurveTo(980, 465, 1150, 520, width, 490);
  context.lineTo(width, height);
  context.lineTo(0, height);
  context.fill();
  for (let index = 0; index < 14; index += 1) {
    const x = 40 + index * 95 + random() * 30;
    const y = 520 - random() * 30;
    // Dunst: Bäume in der Ferne heller und kleiner
    context.fillStyle = `rgba(${110 + random() * 30}, ${160 + random() * 25}, ${120 + random() * 20}, 0.55)`;
    context.beginPath();
    context.arc(x, y - 8, 22 + random() * 14, 0, Math.PI * 2);
    context.fill();
  }

  // Wiese
  const grass = context.createLinearGradient(0, 560, 0, height);
  grass.addColorStop(0, '#7fbf5f');
  grass.addColorStop(1, '#4f9a3c');
  context.fillStyle = grass;
  context.fillRect(0, 590, width, height - 590);

  // Weg
  context.fillStyle = '#d9c9a8';
  context.beginPath();
  context.moveTo(880, height);
  context.bezierCurveTo(840, 800, 900, 690, 1010, 600);
  context.lineTo(1060, 600);
  context.bezierCurveTo(980, 700, 960, 820, 1080, height);
  context.fill();

  // Schatten unter dem Baum
  context.fillStyle = 'rgba(30, 70, 25, 0.35)';
  context.beginPath();
  context.ellipse(560, 805, 260, 40, 0, 0, Math.PI * 2);
  context.fill();

  // Stamm
  const bark = context.createLinearGradient(510, 0, 610, 0);
  bark.addColorStop(0, '#4a3523');
  bark.addColorStop(0.5, '#6b4e33');
  bark.addColorStop(1, '#3f2c1c');
  context.fillStyle = bark;
  context.beginPath();
  context.moveTo(500, 810);
  context.bezierCurveTo(530, 700, 535, 560, 528, 430);
  context.lineTo(590, 430);
  context.bezierCurveTo(585, 560, 590, 700, 625, 810);
  context.closePath();
  context.fill();

  // Hauptäste
  context.strokeStyle = '#4f3824';
  context.lineCap = 'round';
  [
    [550, 470, 420, 330, 18],
    [570, 450, 700, 300, 16],
    [560, 440, 560, 250, 15],
  ].forEach(([x1, y1, x2, y2, w]) => {
    context.lineWidth = w;
    context.beginPath();
    context.moveTo(x1, y1);
    context.quadraticCurveTo((x1 + x2) / 2 + 10, (y1 + y2) / 2, x2, y2);
    context.stroke();
  });

  // Krone aus vielen Blattballen
  for (let index = 0; index < 120; index += 1) {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random());
    const x = 560 + Math.cos(angle) * distance * 250;
    const y = 300 + Math.sin(angle) * distance * 175;
    const shade = random();
    context.fillStyle = `rgba(${40 + shade * 50}, ${110 + shade * 70}, ${40 + shade * 35}, 0.82)`;
    context.beginPath();
    context.arc(x, y, 34 + random() * 30, 0, Math.PI * 2);
    context.fill();
  }

  // Totholz: kahler Ast ragt rechts aus der Krone
  context.strokeStyle = '#7a6a58';
  context.lineWidth = 9;
  context.beginPath();
  context.moveTo(720, 260);
  context.lineTo(835, 205);
  context.moveTo(790, 226);
  context.lineTo(830, 170);
  context.moveTo(810, 216);
  context.lineTo(860, 236);
  context.stroke();

  // Markierungskreis wie bei einer echten Fotodokumentation
  context.strokeStyle = '#ff3b30';
  context.lineWidth = 7;
  context.setLineDash([18, 12]);
  context.beginPath();
  context.ellipse(800, 210, 95, 70, -0.2, 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);

  // Bank
  context.fillStyle = '#7b5536';
  context.fillRect(150, 735, 190, 16);
  context.fillRect(150, 705, 190, 12);
  context.fillStyle = '#3c3c3c';
  context.fillRect(162, 751, 10, 45);
  context.fillRect(318, 751, 10, 45);

  // Beschriftung
  context.fillStyle = 'rgba(0, 0, 0, 0.55)';
  const label = caption;
  context.font = '600 34px -apple-system, "Segoe UI", Roboto, sans-serif';
  const textWidth = context.measureText(label).width;
  const boxX = 32;
  const boxY = height - 92;
  context.beginPath();
  context.roundRect?.(boxX, boxY, textWidth + 48, 60, 14);
  if (!context.roundRect) {
    context.rect(boxX, boxY, textWidth + 48, 60);
  }
  context.fill();
  context.fillStyle = '#ffffff';
  context.fillText(label, boxX + 24, boxY + 41);
};

export const createExampleTreePhoto = async (caption: string, fileName: string): Promise<File> => {
  const canvas = document.createElement('canvas');
  drawExampleTreePhoto(canvas, caption);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  if (!blob) {
    throw new Error('Beispielfoto konnte nicht erzeugt werden.');
  }
  return new File([blob], fileName, { type: 'image/jpeg', lastModified: Date.now() });
};
