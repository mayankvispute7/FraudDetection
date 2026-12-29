import pandas as pd
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.services.graph import build_graph, subgraph, graph_stats


def test_build_graph_nodes_edges():
    df = pd.DataFrame({
        "step": [1, 2],
        "type": ["TRANSFER", "CASH_OUT"],
        "amount": [100.0, 50.0],
        "name_orig": ["C1", "C1"],
        "name_dest": ["C2", "C3"],
        "old_balance_org": [1000.0, 900.0],
        "new_balance_orig": [900.0, 850.0],
        "old_balance_dest": [0.0, 0.0],
        "new_balance_dest": [100.0, 50.0],
        "is_fraud": [0, 1],
    })
    G = build_graph(df)
    assert G.number_of_nodes() == 3
    assert G.number_of_edges() == 2


def test_subgraph_bounded():
    df = pd.DataFrame({
        "step": [1, 1, 2],
        "type": ["TRANSFER", "TRANSFER", "TRANSFER"],
        "amount": [10.0, 10.0, 10.0],
        "name_orig": ["A", "A", "B"],
        "name_dest": ["B", "C", "D"],
        "old_balance_org": [100.0, 100.0, 100.0],
        "new_balance_orig": [90.0, 80.0, 90.0],
        "old_balance_dest": [0.0, 0.0, 0.0],
        "new_balance_dest": [10.0, 10.0, 10.0],
        "is_fraud": [0, 0, 0],
    })
    G = build_graph(df)
    sub = subgraph(G, "A", hops=1, max_nodes=50)
    assert sub["account"] == "A"
    assert sub["node_count"] >= 1
    assert any(n["id"] == "A" for n in sub["nodes"])


def test_graph_stats():
    df = pd.DataFrame({
        "step": [1],
        "type": ["TRANSFER"],
        "amount": [10.0],
        "name_orig": ["A"],
        "name_dest": ["B"],
        "old_balance_org": [100.0],
        "new_balance_orig": [90.0],
        "old_balance_dest": [0.0],
        "new_balance_dest": [10.0],
        "is_fraud": [0],
    })
    G = build_graph(df)
    stats = graph_stats(G)
    assert stats["node_count"] == 2
    assert stats["edge_count"] == 1
