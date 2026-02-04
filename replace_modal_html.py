import sys

with open('visualizer.py', 'r') as f:
    content = f.read()

old_modal = """<!-- Modal restored -->
<div id="modal" class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
  <div class="modal-content">
    <div class="modal-header">
      <h2 class="modal-title" id="modalTitle">Details</h2>
      <button class="close-btn" onclick="closeModal()" aria-label="Close dialog">&times;</button>
    </div>
    <div class="modal-body">
      <div id="modalBody"></div>
    </div>
  </div>
</div>"""

new_modal = """<!-- Beautiful Modal -->
<div id="modal" class="modal-backdrop" onclick="closeModal(event)" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
  <div class="modal-container" onclick="event.stopPropagation()">
    <div class="modal-header">
       <div class="modal-title-group">
          <h2 class="modal-symbol" id="modalTitle">Details</h2>
          <span class="modal-subtitle" id="modalSubtitle">Interaction Details</span>
       </div>
       <button class="modal-close-btn" onclick="closeModal()" aria-label="Close dialog">&times;</button>
    </div>
    <div class="modal-scroll-content" id="modalBody">
       <!-- Dynamic Content -->
    </div>
  </div>
</div>"""

if old_modal in content:
    content = content.replace(old_modal, new_modal)
    print("Replaced Modal HTML")
else:
    print("Could not find exact old modal HTML match")

with open('visualizer.py', 'w') as f:
    f.write(content)
