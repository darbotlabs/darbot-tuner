import json
import os
import re
import sys


def convert_readme(readme_path, output_path):
    sections = {}
    current_section = None
    current_subsection = None
    link_pattern = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")

    with open(readme_path, 'r', encoding='utf-8') as f:
        for line in f:
            header = re.match(r'^(#{2,3})\s+(.*)', line)
            if header:
                level = len(header.group(1))
                title = header.group(2).strip()
                if level == 2:
                    current_section = title
                    sections[current_section] = {"items": [], "subsections": {}}
                    current_subsection = None
                elif level == 3 and current_section:
                    current_subsection = title
                    sections[current_section]["subsections"][current_subsection] = {"items": []}
                continue

            bullet = re.match(r'^\*\s+(.*)', line)
            if bullet and current_section:
                rest = bullet.group(1).strip()
                link = link_pattern.search(rest)
                if link:
                    title = link.group(1)
                    url = link.group(2)
                    desc = rest[link.end():].lstrip(' -')
                    item = {"title": title, "url": url}
                    if desc:
                        item["description"] = desc.strip()
                    if current_subsection:
                        sections[current_section]["subsections"][current_subsection]["items"].append(item)
                    else:
                        sections[current_section]["items"].append(item)

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, 'w', encoding='utf-8') as out:
        json.dump(sections, out, indent=2)


if __name__ == '__main__':
    if len(sys.argv) >= 3:
        convert_readme(sys.argv[1], sys.argv[2])
