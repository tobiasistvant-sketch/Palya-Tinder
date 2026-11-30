"""Build the browser data from the three reviewed Markdown documents."""
import json
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
def read(topic):
    return next(root.glob(f'Pálya-Tinder · *{topic}* · Tóbiás-stílus.md')).read_text()

route_doc = read('Második kör')
headings = list(re.finditer(r'^## Útvonal (pt-\d+) · (.+)$', route_doc, re.M))
data = {}
for i, heading in enumerate(headings):
    body = route_doc[heading.end():headings[i+1].start() if i+1 < len(headings) else None].strip()
    scene = body.split('\n\n')[0]
    links = re.findall(r'^([AB]) · (pt-\d+) · .+$', body, re.M)
    assert [side for side, _ in links] == ['A', 'B'], heading.group(1)
    data[heading.group(1)] = dict(scene=scene, routes=dict(links))

followups = re.findall(r'^[AB] · (pt-\d+) · .+\n\n([^\n]+)', route_doc, re.M)
assert len(followups) == 426
assert all(data[identifier]['scene'] == scene for identifier, scene in followups)

recommendations = read('212 szakma')
third = read('Harmadik kör')
teacher = third.split('# Tanító · pt-098\n')[1].split('# Kétféle út')[0]
recommendations += '\n## Tanító · pt-098\n' + teacher
headings = list(re.finditer(r'^## (.+) · (pt-\d+)$', recommendations, re.M))
for i, heading in enumerate(headings):
    body = recommendations[heading.end():headings[i+1].start() if i+1 < len(headings) else None]
    sections = re.findall(r'^(?:## )?(Mit tanulnál meg\?|Milyen egy munkanap\?|Ezt gondold végig)\n\n([^\n]+)', body, re.M)
    assert len(sections) == 3, heading.group(2)
    data[heading.group(2)].update(name=heading.group(1), recommendation=dict(sections))

catalog = json.loads((root / 'occupations.hu-RO.json').read_text())
assert len(headings) == len(data) == 213
assert set(data) == {job['id'] for job in catalog['occupations']}
assert all('recommendation' in job and all(link in data for link in job['routes'].values())
           for job in data.values())
teacher_paths = {
    'chosen': teacher.split('## Miért került ez eléd?\n\n')[1].split('\n\n')[0],
    'tied': re.search(r'^„(Szívesen leülnél a sulissal.+)”$', third, re.M)[1],
}
(root / 'reviewed.hu.json').write_text(json.dumps(
    {'jobs': data, 'teacherPaths': teacher_paths}, ensure_ascii=False, indent=2) + '\n')
