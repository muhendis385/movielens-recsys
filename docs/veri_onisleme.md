**python -m ml.prepare_data** komutu çalıştırıldıktan sonra

- fetch_sec: 0.9517758000001777
- raw_positive: 575281
- raw_duplicates: 0
- raw_nulls: 0
- after_filter: 574376
- users_before: 6038
- users_after: 6034
- items_before: 3533
- items_after: 3125
- test_dropped_cold_items: 0
- preprocess_sec: 0.33966449999979886
- train_rows: 461948
- test_rows: 112428
- matrix_shape: (6034, 3125)
- train_sparsity_pct: 97.55015976135233


- - - raw_duplicates ve raw_nulls 0 olmalı. (Birincil anahtar ve NOT NULL kısıtları sayesinde, "veri bütünlüğünü şema garanti ediyor.)