import sys
import os

with open('app.py', 'r') as f:
    content = f.read()

# Replace the hardcoded run command
old_run = "app.run(host='127.0.0.1', port=5007, debug=False, threaded=True, use_reloader=True)"
new_run = "port = int(os.environ.get('PORT', 5007))\n    app.run(host='0.0.0.0', port=port, debug=False, threaded=True)"

if old_run in content:
    content = content.replace(old_run, new_run)
    print("Replaced app.run command")
else:
    print("Could not find exact app.run match, checking for variations...")
    # It might be slightly different in whitespace or params
    # Let's try a regex or manual look if this fails.

with open('app.py', 'w') as f:
    f.write(content)
