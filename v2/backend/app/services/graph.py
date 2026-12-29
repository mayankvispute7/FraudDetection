import networkx as nx
import pandas as pd


def build_graph(df: pd.DataFrame) -> nx.DiGraph:
    """Build a directed money-flow graph from transactions."""
    G = nx.DiGraph()
    for _, row in df.iterrows():
        orig = str(row["name_orig"])
        dest = str(row["name_dest"])
        amount = float(row["amount"])

        if G.has_edge(orig, dest):
            G[orig][dest]["amount"] += amount
            G[orig][dest]["count"] += 1
            G[orig][dest]["steps"].append(int(row["step"]))
        else:
            G.add_edge(
                orig,
                dest,
                amount=amount,
                count=1,
                type=str(row.get("type", "UNKNOWN")),
                steps=[int(row["step"])],
            )

        # Node aggregates (nodes may already exist from add_edge auto-creation)
        for node, vol, direction in (
            (orig, amount, "out"),
            (dest, amount, "in"),
        ):
            if "incoming_volume" not in G.nodes[node]:
                G.nodes[node]["incoming_volume"] = 0.0
                G.nodes[node]["outgoing_volume"] = 0.0
                G.nodes[node]["tx_count"] = 0
            if direction == "out":
                G.nodes[node]["outgoing_volume"] += vol
            else:
                G.nodes[node]["incoming_volume"] += vol
            G.nodes[node]["tx_count"] += 1

    return G


def subgraph(G: nx.DiGraph, account: str, hops: int = 2, max_nodes: int = 150):
    """Return a bounded subgraph around an account (1 or 2 hops)."""
    if account not in G:
        return {"nodes": [], "edges": [], "account": account, "hops": hops}

    seen = {account}
    frontier = {account}
    for _ in range(hops):
        next_frontier = set()
        for node in frontier:
            for nbr in list(G.successors(node)) + list(G.predecessors(node)):
                if nbr not in seen:
                    seen.add(nbr)
                    next_frontier.add(nbr)
            if len(seen) >= max_nodes:
                break
        frontier = next_frontier
        if len(seen) >= max_nodes:
            break

    sub = G.subgraph(seen).copy()

    nodes = []
    for n in sub.nodes:
        d = sub.nodes[n]
        total = d.get("incoming_volume", 0) + d.get("outgoing_volume", 0)
        activity = "high" if total > 100000 else ("medium" if total > 10000 else "low")
        nodes.append(
            {
                "id": n,
                "label": n,
                "incoming_volume": round(d.get("incoming_volume", 0), 2),
                "outgoing_volume": round(d.get("outgoing_volume", 0), 2),
                "tx_count": d.get("tx_count", 0),
                "degree": sub.degree(n),
                "activity_level": activity,
                "is_fraud_involved": False,
            }
        )

    edges = []
    for u, v, d in sub.edges(data=True):
        edges.append(
            {
                "source": u,
                "target": v,
                "amount": round(d.get("amount", 0), 2),
                "count": d.get("count", 1),
                "type": d.get("type", "UNKNOWN"),
                "first_step": min(d.get("steps", [0])),
                "last_step": max(d.get("steps", [0])),
            }
        )

    return {
        "account": account,
        "hops": hops,
        "nodes": nodes,
        "edges": edges,
        "node_count": len(nodes),
        "edge_count": len(edges),
    }


def graph_stats(G: nx.DiGraph) -> dict:
    """Global graph statistics."""
    return {
        "node_count": G.number_of_nodes(),
        "edge_count": G.number_of_edges(),
        "weak_components": nx.number_weakly_connected_components(G),
        "density": nx.density(G),
    }
