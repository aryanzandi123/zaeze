import sys

with open('visualizer.py', 'r') as f:
    content = f.read()

# 1. Reorder Buttons
old_buttons = """      <div class="view-tabs">
        <button class="header-btn tab-btn active" onclick="switchView('graph')">Graph View</button>
        <button class="header-btn tab-btn" onclick="switchView('table')">Table View</button>
        <button class="header-btn tab-btn" onclick="switchView('chat')">Chat</button>
        <button class="header-btn tab-btn" onclick="switchView('card')">Card View</button>
      </div>"""

new_buttons = """      <div class="view-tabs">
        <button class="header-btn tab-btn active" onclick="switchView('card')">Card View</button>
        <button class="header-btn tab-btn" onclick="switchView('graph')">Graph View</button>
        <button class="header-btn tab-btn" onclick="switchView('table')">Table View</button>
        <button class="header-btn tab-btn" onclick="switchView('chat')">Chat</button>
      </div>"""

content = content.replace(old_buttons, new_buttons)

# 2. Hide Network View by default
old_network = '<div id="network" class="view-container">'
new_network = '<div id="network" class="view-container" style="display:none;">'
content = content.replace(old_network, new_network)

# 3. Show Card View by default
# The line is: <div id="card-view" class="view-container" style="display:none; width: 100%; height: 100%; background: #0a0612; position: relative; overflow: hidden;">
old_card = 'style="display:none; width: 100%;'
new_card = 'style="width: 100%;'
# Be careful with partial matches, let's look for the specific ID context
card_context = '<div id="card-view" class="view-container" style="display:none; width: 100%;'
new_card_context = '<div id="card-view" class="view-container" style="width: 100%;'
content = content.replace(card_context, new_card_context)

with open('visualizer.py', 'w') as f:
    f.write(content)
