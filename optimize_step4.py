import sys

with open('scripts/pathway_v2/step4_build_hierarchy_backwards.py', 'r') as f:
    content = f.read()

# Locate the loop processing results
# It looks like:
# for result in results:
# ...
# parent_graph = build_parent_graph(PathwayParent)
# if would_create_cycle(...)

old_block = """                # Prevent cycles - check with actual graph state
                parent_graph = build_parent_graph(PathwayParent)
                if would_create_cycle(child_pw.id, parent_pw.id, parent_graph):
                    logger.warning(f"  Skipping '{child_name}' -> '{parent_name}': would create cycle")
                    continue"""

# We will move build_parent_graph OUTSIDE the loop.
# But simply moving it outside in the file replacement is hard with string replacement.
# I will define a new block that uses a pre-built graph if available, or builds it locally but less frequently?
# Better: Build it before the loop, and update it.

# Actually, simply checking against the pre-loop graph is safer than re-querying DB 100 times.
# New edges added in this batch are unlikely to form immediate cycles with *other* new edges in the same batch unless there's a specific A->B, B->A in the same batch.
# But strictly, we should update the graph.

# Let's replace the whole result processing loop setup to initialize the graph once.

# Find the start of the loop
loop_start = "            # Process results\n            next_level_candidates = set()"
new_loop_setup = """            # Process results
            next_level_candidates = set()

            # Optimization: Build graph once per batch
            parent_graph = build_parent_graph(PathwayParent)"""

content = content.replace(loop_start, new_loop_setup)

# Now replace the inner check to use the variable we just created
inner_check_old = """                # Prevent cycles - check with actual graph state
                parent_graph = build_parent_graph(PathwayParent)
                if would_create_cycle(child_pw.id, parent_pw.id, parent_graph):"""

inner_check_new = """                # Prevent cycles - check with actual graph state
                # Optimized: uses pre-built graph from batch start
                if would_create_cycle(child_pw.id, parent_pw.id, parent_graph):"""

content = content.replace(inner_check_old, inner_check_new)

# We also need to add the new edge to the graph if we commit it, so subsequent checks in the same batch see it!
# Find where the link is added
link_add = """                link = PathwayParent(
                    child_pathway_id=child_pw.id,
                    parent_pathway_id=parent_pw.id,
                    relationship_type='is_a'
                )
                db.session.add(link)
                db.session.commit()"""

link_add_new = """                link = PathwayParent(
                    child_pathway_id=child_pw.id,
                    parent_pathway_id=parent_pw.id,
                    relationship_type='is_a'
                )
                db.session.add(link)
                db.session.commit()

                # Update in-memory graph for subsequent checks in this batch
                if child_pw.id not in parent_graph: parent_graph[child_pw.id] = []
                parent_graph[child_pw.id].append(parent_pw.id)"""

content = content.replace(link_add, link_add_new)

with open('scripts/pathway_v2/step4_build_hierarchy_backwards.py', 'w') as f:
    f.write(content)

print("Optimized Step 4 cycle checking.")
