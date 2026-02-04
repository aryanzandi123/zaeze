import sys
import re

with open('static/visualizer.js', 'r') as f:
    content = f.read()

# 1. Update Charge (Repulsion)
# Old: .strength(d => { ... return -200; })
# We want to boost these numbers significantly.
# I'll use regex to find the return values and replace them.

def replace_charge(match):
    block = match.group(0)
    block = block.replace('-350', '-1200') # Pathways
    block = block.replace('-100', '-400')  # Reference
    block = block.replace('-200', '-800')  # Standard
    block = block.replace('distanceMax(500)', 'distanceMax(2000)')
    return block

# Regex covers the entire charge force block
content = re.sub(r"\.force\('charge', d3\.forceManyBody\(\)(.|\n)*?\.distanceMax\(500\)\s*\)", replace_charge, content)

# 2. Update Collision
# Increase strength and iterations
def replace_collide(match):
    block = match.group(0)
    block = block.replace('strength(0.7)', 'strength(1.0)')
    block = block.replace('iterations(2)', 'iterations(4)')
    # Increase base buffer for interactors
    block = block.replace('+ 20;', '+ 40;')
    block = block.replace('+ 35;', '+ 50;')
    return block

content = re.sub(r"\.force\('collide', d3\.forceCollide\(\)(.|\n)*?\.iterations\(2\)\s*\)", replace_collide, content)

with open('static/visualizer.js', 'w') as f:
    f.write(content)

print("Graph physics updated.")
