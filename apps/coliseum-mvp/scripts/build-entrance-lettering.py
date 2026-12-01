"""Build a small, texture-free outline subset for the entrance inscription.

Optional authoring utility; the generated module is checked in, so runtime,
validation and export do not require Python/fontTools or a system font.
"""
import argparse
import json
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

parser = argparse.ArgumentParser()
parser.add_argument('--font', default='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
args = parser.parse_args()
font = TTFont(args.font)
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()
scale = 1 / font['head'].unitsPerEm

class Pen(BasePen):
    def __init__(self):
        super().__init__(glyphs)
        self.commands = []
    def point(self, p):
        return [round(v * scale, 6) for v in p]
    def _moveTo(self, p):
        self.commands.append(['M', *self.point(p)])
    def _lineTo(self, p):
        self.commands.append(['L', *self.point(p)])
    def _qCurveToOne(self, a, b):
        self.commands.append(['Q', *self.point(a), *self.point(b)])
    def _curveToOne(self, a, b, c):
        self.commands.append(['C', *self.point(a), *self.point(b), *self.point(c)])
    def _closePath(self):
        self.commands.append(['Z'])

subset = {}
for char in sorted(set('LOS ANGELES MEMORIAL COLISEUM0123456789')):
    name = cmap[ord(char)]
    pen = Pen()
    glyphs[name].draw(pen)
    subset[char] = {'advance': round(font['hmtx'][name][0] * scale, 6), 'commands': pen.commands}
out = Path(__file__).resolve().parents[1] / 'dist/entrance-glyphs.js'
out.write_text('// DejaVu Sans outline subset. See vendor/DEJAVU-LICENSE.txt.\nexport const ENTRANCE_GLYPHS = ' + json.dumps(subset, separators=(',', ':')) + ';\n')
print(f'Wrote {len(subset)} outline glyphs')
