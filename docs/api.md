# API Dokümantasyonu
 
MovieLens öneri sisteminin FastAPI ile yazılmış REST API'si. API **model çalıştırmaz**: `ml/pipeline.py` tarafından PostgreSQL'e yazılmış hazır önerileri ve metrikleri okuyup JSON olarak sunar.
 
- **Temel adres:** `http://127.0.0.1:8000`
- **Çalıştırma (proje ana klasöründe):** `uvicorn api.main:app`
- **Etkileşimli dokümantasyon:** `http://127.0.0.1:8000/docs` (Swagger arayüzü)
- **Yanıt biçimi:** JSON
- **Yöntem:** Tüm uç noktalar `GET`
- **Süre başlığı:** Her yanıtta sunucu tarafı işlem süresi `X-Process-Time-ms` başlığında (milisaniye) döner.
> Aşağıdaki örnek yanıtlardaki değerler örnektir. Çalıştırdığın sistemin gerçek çıktısı `run_id`, `created_at` gibi alanlarda farklı olabilir.
 
## Uç noktalara genel bakış
 
| Yol | Ne yapar | Parametreler |
|---|---|---|
| `GET /health` | API ve veritabanı bağlantısının çalışıp çalışmadığını kontrol eder | yok |
| `GET /models` | Veritabanında sonuçları bulunan modellerin listesi | yok |
| `GET /metrics` | Tüm modellerin değerlendirme metrikleri ve eğitim süreleri | yok |
| `GET /recommendations/{user_id}` | Kullanıcının ilk 10 film önerisi | `user_id` (yol), `model` (sorgu, varsayılan `item_knn_50`) |
| `GET /users/{user_id}/liked` | Kullanıcının beğendiği (puan ≥ 4) filmler, en yeniden başlayarak | `user_id` (yol), `limit` (sorgu, 1-50, varsayılan 10) |
 
---
 
## `GET /health`
 
API ayakta mı ve veritabanına bağlanabiliyor mu kontrol eder (`SELECT 1` çalıştırır).
 
**Örnek istek**
 
```
GET /health
```
 
**Örnek yanıt (200)**
 
```json
{
  "status": "ok"
}
```
 
---
 
## `GET /models`
 
`model_runs` tablosundaki kayıtları listeler. Geçerli `model` değerlerini görmek için kullanılır.
 
**Örnek istek**
 
```
GET /models
```
 
**Örnek yanıt (200)**
 
```json
[
  {"run_id": 16, "algorithm": "popularity", "created_at": "2026-11-13T10:42:17.123456"},
  {"run_id": 17, "algorithm": "item_knn_10", "created_at": "2026-11-13T10:42:19.456789"},
  {"run_id": 18, "algorithm": "item_knn_20", "created_at": "2026-11-13T10:42:21.789012"},
  {"run_id": 19, "algorithm": "item_knn_50", "created_at": "2026-11-13T10:42:24.012345"},
  {"run_id": 20, "algorithm": "item_knn_100", "created_at": "2026-11-13T10:42:26.345678"}
]
```
 
---
 
## `GET /metrics`
 
Her modelin K=10 için Precision, Recall, F1 ve NDCG değerlerini, parametrelerini ve eğitim süresini döndürür. Veriler `model_runs` tablosundan gelir.
 
**Örnek istek**
 
```
GET /metrics
```
 
**Örnek yanıt (200), kısaltılmıştır**
 
```json
[
  {
    "run_id": 19,
    "algorithm": "item_knn_50",
    "params": {
      "similarity": "cosine",
      "n_neighbors": 50,
      "positive_threshold": 4,
      "min_user_pos": 5,
      "min_item_pos": 5,
      "test_fraction": 0.2
    },
    "k": 10,
    "precision_at_k": 0.0804,
    "recall_at_k": 0.064,
    "f1_at_k": 0.0568,
    "ndcg_at_k": 0.0965,
    "train_time_sec": 0.18,
    "created_at": "2026-11-13T10:42:24.012345"
  }
]
```
 
---
 
## `GET /recommendations/{user_id}`
 
Seçilen modelin bir kullanıcı için ürettiği ilk 10 öneriyi, `recommendations` ve `movies` tablolarını birleştirerek döndürür. Kullanıcının daha önce beğendiği filmler önerilmez.
 
**Parametreler**
 
| Ad | Yeri | Zorunlu | Açıklama |
|---|---|---|---|
| `user_id` | yol | evet | Kullanıcı numarası (tamsayı) |
| `model` | sorgu | hayır | Algoritma adı. Varsayılan `item_knn_50`. Geçerli değerler için `GET /models` |
 
`model` verildiğinde aynı algoritmaya ait en son çalıştırma (en büyük `run_id`) kullanılır.
 
**Örnek istek**
 
```
GET /recommendations/1?model=item_knn_50
```
 
**Örnek yanıt (200), ilk 3 öneri gösterilmiştir**
 
```json
{
  "user_id": 1,
  "model": "item_knn_50",
  "run_id": 19,
  "recommendations": [
    {"rank": 1, "movie_id": 1198, "title": "Raiders of the Lost Ark (1981)", "score": 9.65},
    {"rank": 2, "movie_id": 1196, "title": "Star Wars: Episode V - The Empire Strikes Back (1980)", "score": 9.044},
    {"rank": 3, "movie_id": 318, "title": "Shawshank Redemption, The (1994)", "score": 8.722}
  ]
}
```
# uygulama değişikliği: önerilen filmlere tür (genres) eklendi. 
- Yukarıdaki json'da genres bulunmadığı için bu bilgilendirme yapılmaktadır. Önerilenlerdeki listelenen filmlere ek olarak film tür bilgisi de eklendi, arayüz için JOIN ile çekilmektedir. 


**`score` alanı:** Modelin ürettiği sıralama puanıdır. Item-based CF'de kullanıcının beğendiği filmlerin, bu filme olan cosine benzerliklerinin toplamıdır (1'i geçebilir). Popülerlik modelinde filmin train'deki beğeni sayısıdır. Skorlar modeller ve kullanıcılar arasında doğrudan karşılaştırılamaz, yalnızca bir kullanıcının kendi önerilerinin sırasını belirler.
 
**Hata yanıtları**
 
| Durum | Ne zaman | Örnek |
|---|---|---|
| `404` | Model adı bulunamadı | `{"detail": "'xyz' adlı model bulunamadı. Mevcut modeller için GET /models kullanın."}` |
| `404` | Kullanıcı yok | `{"detail": "999999 numaralı kullanıcı bulunamadı."}` |
| `404` | Kullanıcı var ama öneri yok (ön işlemedeki minimum etkileşim eşiğinde elenmiş) | `{"detail": "Bu kullanıcı için öneri yok (ön işlemedeki minimum etkileşim eşiğinde elenmiş olabilir)."}` |
| `422` | `user_id` tamsayı değil (FastAPI otomatik doğrulaması) | doğrulama hatası ayrıntıları |
 
---
 
## `GET /users/{user_id}/liked`
 
Kullanıcının beğendiği (puan 4 veya 5) filmleri, en yeni puandan başlayarak listeler. Önerilerin yanında "bu kullanıcı neleri beğenmişti" bilgisini göstermek için kullanılır.
 
**Parametreler**
 
| Ad | Yeri | Zorunlu | Açıklama |
|---|---|---|---|
| `user_id` | yol | evet | Kullanıcı numarası (tamsayı) |
| `limit` | sorgu | hayır | Kaç film döneceği, 1 ile 50 arası, varsayılan 10 |
 
**Örnek istek**
 
```
GET /users/1/liked?limit=2
```
 
**Örnek yanıt (200), yalnızca alan yapısını göstermek için**
 
```json
{
  "user_id": 1,
  "liked": [
    {"movie_id": 1193, "title": "One Flew Over the Cuckoo's Nest (1975)", "rating": 5, "rated_at": "2000-12-31T22:12:40"},
    {"movie_id": 3408, "title": "Erin Brockovich (2000)", "rating": 4, "rated_at": "2000-12-31T22:00:19"}
  ]
}
```
 
**Not:** Liste, modelin test olarak ayırdığı dönemdeki beğenileri de içerir. Bu yüzden önerilerle örtüşen bir film görülebilir, bu modelin isabetli bir tahmin yaptığı anlamına gelebilir.
 
**Hata yanıtları**
 
| Durum | Ne zaman | Örnek |
|---|---|---|
| `404` | Kullanıcı yok | `{"detail": "999999 numaralı kullanıcı bulunamadı."}` |
| `422` | `user_id` tamsayı değil veya `limit` 1-50 dışında | doğrulama hatası ayrıntıları |
 
---
 
## Tasarım notları
 
- **Okuma-yazma ayrımı:** Model eğitimi ve değerlendirmesi ayrı bir komutla çalışır (`python -m ml.pipeline`) ve sonuçları veritabanına yazar. API yalnızca bu sonuçları okur, bu yüzden yanıtlar hızlıdır.
- **Parametreli sorgular:** Tüm SQL sorguları bağlı parametrelerle (`:user_id` gibi) çalışır, kullanıcı girdisi SQL metnine doğrudan eklenmez (SQL injection koruması).
- **İletişim:** İstemci ile API arasında HTTP/REST ve JSON, API ile veritabanı arasında SQL (SQLAlchemy ve psycopg, bağlantı havuzu).
- **CORS:** Geliştirme kolaylığı için tüm kaynaklara açıktır. Gerçek bir ortamda izin verilen adresler kısıtlanmalıdır.
- **Önbellek yok:** Öneriler önceden hesaplanıp indeksli tabloda tutulduğu için sorgular zaten çok kısa sürer, bu yüzden cache katmanı eklenmemiştir.