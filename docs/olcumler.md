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


### Hafta 3: prepare_data.py çıktısı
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



### Hafta 5: pipeline
Train matrisi: (6034, 3125), test beğeni sayısı: 112428
 run_id        model  precision@10  recall@10  f1@10  ndcg@10  coverage  egitim_saniyesi  db_yazma_saniyesi
     16   popularity        0.0658     0.0415 0.0415   0.0749     0.027             0.00               1.07
     17  item_knn_10        0.0812     0.0698 0.0596   0.0985     0.195             0.18               1.37
     18  item_knn_20        0.0806     0.0663 0.0578   0.0975     0.165             0.18               1.42
     19  item_knn_50        0.0804     0.0640 0.0568   0.0965     0.140             0.18               1.38
     20 item_knn_100        0.0809     0.0635 0.0564   0.0971     0.118             0.18               1.34

Değerlendiren kullanıcı sayısı: 6034

run_id      satir   kullanici
    16	    60340	  6034
    17	    60340	  6034
    18	    60340	  6034
    19	    60340	  6034
    20	    60340	  6034

### Hafta 6: api/measure.py
→→→ 
/metrics                     n= 50 medyan=  14 8 ms p95=  19.2 ms 
/recommendations/{id}        n=200 medyan=  12.9 ms p95=  20.6 ms 
/users/{id}/liked            n=200 medyan=   8.0 ms p95=  11.3 ms    

# API Performans Testi Sonuçları

API endpoint'leri üzerinde gerçekleştirilen performans testlerinde üç farklı endpoint değerlendirilmiştir.

- **/metrics:** 50 istekte 14.8 ms medyan, 19.2 ms p95 yanıt süresi elde edilmiştir.
- **/recommendations/{id}:** 200 istekte 12.9 ms medyan, 20.6 ms p95 yanıt süresi elde edilmiştir.
- **/users/{id}/liked:** 200 istekte 8.0 ms medyan, 11.3 ms p95 yanıt süresi elde edilmiştir.

# Değerlendirme

Test sonuçlarına göre üç endpoint de düşük yanıt süreleri sergilemiştir. En düşük gecikme değerleri `/users/{id}/liked` endpoint'inde, en yüksek p95 değeri ise `/recommendations/{id}` endpoint'inde gözlemlenmiştir.

Genel olarak API, gerçekleştirilen **sıralı istek** testlerinde başarılı bir performans göstermiştir.

### Hafta 8: NORMALIZE VE JSONB DENEYLERİ

**Disk Boyutu bilgisi**
movie_genres	499712
genres	40960
movies_doc	491520