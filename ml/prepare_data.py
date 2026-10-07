'''from ml.data import prepare

if __name__ == "__main__":
    p = prepare()
    for key, value in p.stats.items():
        print(f"{key}: {value}")'''


from ml.data import load_positive_interactions, load_all_then_filter

if __name__ == "__main__":
    sql_df, sql_time = load_positive_interactions()
    pandas_df, pandas_time = load_all_then_filter()

    print("SQL filtreleme:")
    print(f"  Satır sayısı: {len(sql_df)}")
    print(f"  fetch_sec: {sql_time:.4f}")

    print("\nPandas filtreleme:")
    print(f"  Satır sayısı: {len(pandas_df)}")
    print(f"  fetch_sec: {pandas_time:.4f}")        