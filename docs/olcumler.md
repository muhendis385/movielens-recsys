Sorgu	İndeks öncesi plan	Süre (ms)	İndeks sonrası plan	      Süre (ms)
S1	      Index Scan         0.048 ms        Index Scan           0.040 ms
S2	   Parallel Seq Scan    25.554 ms     Bitmap Index Scan       3.030 ms
S3	   Parallel Seq Scan	26.102 ms  Parallel Index Only Scan  18.469 ms
S4	   Parallel Seq Scan	96.745 ms     Parallel Seq Scan     109.176 ms
S5	       Seq Scan          1.293 ms     Bitmap Index Scan       1.138 ms


RAPOR:

- S1: Zaten primary key indeksini kullanıyordu.
→ Ek indeks neredeyse hiçbir fark yaratmadı.

- S2: movie_id indeksi çok işe yaradı.
→ **25.554** → **3.030** ms, yaklaşık %88 daha hızlı.

- S3: Tarih indeksi işe yaradı.
→ Parallel Seq Scan → Parallel Index Only Scan
→ Yaklaşık **%29** daha hızlı.

- S4: İndeks kullanılmadı.
→ PostgreSQL hâlâ Parallel Seq Scan tercih etmiş.
→ Hatta ölçümünde daha yavaş çıkmış. Bu normal; sorgu bütün ratings üzerinde aggregation yaptığı için indeks kullanmak avantajlı olmayabilir.

- S5: İndeks sonrasında Bitmap Index Scan kullanılmış ve sorgu süresi **1.293 ms → 1.138 ms** olarak düşmüştür. Ancak fark oldukça küçüktür. Bu sonuç, indeks kullanımının her zaman büyük bir performans artışı sağlamadığını göstermektedir.
  → Seq Scan → Bitmap Index Scan
  → İndeks kullanılmış olsa da performans kazancı sorgunun yapısına ve veri miktarına bağlıdır.

İndeksler her sorguyu otomatik olarak hızlandırmaz. S2 ve S3'te belirgin performans artışı sağlanırken, S4'te indeks kullanımı performans artışı sağlamamış ve S5'te indeks kullanımı sorgunun çalışma süresini **%12** azaltmıştır. PostgreSQL sorgu maliyetine göre indeks kullanıp kullanmamaya karar vermektedir.



SQL filtreleme:
  Satır sayısı: 575281
  fetch_sec: 0.7863

Pandas filtreleme:
  Satır sayısı: 575281
  fetch_sec: 1.2389


           Satır         Fetch Sec.
SQL        575281          0.7863

PANDAS     575281          1.2389 


  - SQL filtreleme ile Pandas filtreleme süreleri test edilmiştir. (SQL 0.7863 sn ve 1.2389 sn). Ancak Pandas yöntemi tüm kayıtları veritabanından çekip filtrelediği için daha fazla veri transferine neden olmaktadır. Tek ölçümdeki küçük süre farkı ölçüm dalgalanması olarak değerlendirilebilir; filtrelemenin SQL tarafında yapılması veri transferini azaltması açısından daha uygun yaklaşımdır. 