import re

with open('static/visualizer.js', 'r') as f:
    content = f.read()

# Find the start of the function
start_idx = content.find('function showAggregatedInteractionsModal(nodeLinks, clickedNode) {')
if start_idx == -1:
    print("Function not found")
    exit()

# Find the matching closing brace
open_braces = 0
end_idx = -1
for i in range(start_idx, len(content)):
    if content[i] == '{':
        open_braces += 1
    elif content[i] == '}':
        open_braces -= 1
        if open_braces == 0:
            end_idx = i + 1
            break

if end_idx != -1:
    print(content[start_idx:end_idx])
else:
    print("Could not find end of function")
