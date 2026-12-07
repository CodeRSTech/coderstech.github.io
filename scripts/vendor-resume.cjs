const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const files = [
  ['node_modules/jspdf/dist/jspdf.umd.min.js', 'assets/vendor/resume/jspdf.umd.min.js'],
  ['node_modules/jspdf/LICENSE', 'assets/vendor/resume/jspdf-LICENSE.txt'],
  ['node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf', 'assets/vendor/resume/DejaVuSans.ttf'],
  ['node_modules/dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf', 'assets/vendor/resume/DejaVuSans-Bold.ttf'],
  ['node_modules/dejavu-fonts-ttf/ttf/DejaVuSerif.ttf', 'assets/vendor/resume/DejaVuSerif.ttf'],
  ['node_modules/dejavu-fonts-ttf/ttf/DejaVuSerif-Bold.ttf', 'assets/vendor/resume/DejaVuSerif-Bold.ttf'],
  ['node_modules/dejavu-fonts-ttf/ttf/DejaVuSansMono.ttf', 'assets/vendor/resume/DejaVuSansMono.ttf'],
  ['node_modules/dejavu-fonts-ttf/ttf/DejaVuSansMono-Bold.ttf', 'assets/vendor/resume/DejaVuSansMono-Bold.ttf'],
  ['node_modules/dejavu-fonts-ttf/LICENSE', 'assets/vendor/resume/dejavu-LICENSE.txt']
];

for (const [source, target] of files) {
  const destination = path.join(root, target);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(root, source), destination);
}
