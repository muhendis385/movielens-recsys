# Kullanıcı Beğenisine Dayalı Film Öneri Sistemi

PostgreSQL veritabanı, Python tabanlı bir öneri modeli, FastAPI REST API ve tarayıcıda çalışan bir arayüzden oluşan uçtan uca bir film öneri sistemi. Veri kaynağı **MovieLens 1M** veri setidir. Model, kullanıcıların puanlarından öğrendiği item-based işbirlikçi filtreleme yöntemini kullanır ve sonuçlarını yine veritabanına yazar.

---

## Gereksinimler

* **Docker Desktop** (Windows, macOS veya Linux)
* **Git**
* **Python 3.12** *(yalnızca Docker dışı geliştirme için, kurulum için gerekmez)*

---

## Veri Seti

> **Önemli:** Bu depo veri setini içermez. [GroupLens MovieLens 1M](https://grouplens.org/datasets/movielens/) sayfasından `ml-1m.zip` dosyasını indirip açın ve içindeki `ml-1m` klasörünü projenin `data/` klasörüne koyun.

Sonuç şu şekilde olmalıdır:

```text
data/ml-1m/ratings.dat
data/ml-1m/movies.dat
data/ml-1m/users.dat
```

---

## Kurulum (Bir Kez)

Depoyu klonlayın ve `.env` dosyasını oluşturun:

```powershell
git clone https://github.com/muhendis385/movielens-recsys/
cd movielens-recsys
copy .env.example .env
```

`.env` dosyasındaki `POSTGRES_PASSWORD` değerini kendi şifrenizle değiştirin. Basit tutun: harf ve rakam kullanın; tırnak işareti, `$` ya da `#` içermesin.

Ardından aşağıdaki komutları sırayla çalıştırın *(import ve pipeline işlemleri birkaç dakika sürebilir)*:

```powershell
docker compose up -d db
docker compose run --rm api python db/import_data.py
Get-Content db/indexes.sql | docker compose exec -T db psql -U recsys -d recsys
docker compose run --rm api python -m ml.pipeline
docker compose up -d --build api
```

---

## Çalıştırma

Kurulumdan sonra projeyi başlatmak için:

```powershell
docker compose up -d
```

Tarayıcıda `http://localhost:8000` adresini açın. Arayüz ve API aynı adresten çalışır.

**Durdurmak için:**

```powershell
docker compose stop
```

**Veritabanını ve tüm sonuçları silmek için** *(yeniden kurulum gerektirir)*:

```powershell
docker compose down -v
```

---

## Kullanılan Teknolojiler

| Katman | Teknoloji |
| :--- | :--- |
| **Veritabanı** | PostgreSQL 16 |
| **Konteyner** | Docker, Docker Compose |
| **ML ve Veri İşleme** | Python, pandas, NumPy, SciPy, scikit-learn |
| **Veritabanı Erişimi** | SQLAlchemy, psycopg |
| **API** | FastAPI, Uvicorn |
| **Arayüz** | HTML, CSS, JavaScript *(framework yok)* |

---

## Proje Yapısı

```text
movielens-recsys/
├── api/
│   ├── main.py                # FastAPI uç noktaları ve arayüzün sunumu
│   └── measure.py             # API yanıt süresi ölçümü (rapor için)
├── db/
│   ├── schema.sql             # Tablo ve kısıt tanımları
│   ├── import_data.py         # .dat dosyalarını veritabanına bir kez yükler
│   ├── indexes.sql            # İndeksler (veri yüklendikten sonra çalışır)
│   ├── queries.sql            # İndeks öncesi/sonrası ölçüm sorguları
│   └── jsonb_experiment.sql   # Normalize tablo ile JSONB karşılaştırması
├── ml/
│   ├── __init__.py
│   ├── db.py                  # Veritabanı bağlantısı
│   ├── data.py                # Veri çekme, beğeni tanımı, filtreleme, train/test ayrımı
│   ├── models.py              # Popülerlik ve item-based CF modelleri, öneri üretimi
│   ├── evaluate.py            # Precision, Recall, F1, NDCG, coverage
│   └── pipeline.py            # Ana akış: eğit, değerlendir, veritabanına yaz
├── web/
│   ├── index.html             # Arayüz
│   ├── style.css
│   └── app.js
├── docs/                      # Kararlar, ölçümler, sonuçlar, diyagramlar
├── Dockerfile
├── docker-compose.yml
├── requirements.txt
└── .env.example
```

---

## API Uç Noktaları

| Metot ve Yol | Açıklama |
| :--- | :--- |
| `GET /health` | Sağlık kontrolü |
| `GET /models` | Sonuçları olan modeller |
| `GET /metrics` | Model metrikleri ve eğitim süreleri |
| `GET /recommendations/{user_id}?model=item_knn_50` | Kullanıcının ilk 10 önerisi |
| `GET /users/{user_id}/liked` | Kullanıcının beğendiği filmler |

Ayrıntılı örnekler için `docs/api.md` dosyasına bakın. Etkileşimli dokümantasyon: `http://localhost:8000/docs`

---

## Yöntem Özeti

* **Beğeni:** Puanı 4 veya 5 olan etkileşimler "beğendi" (`1`), diğerleri `0` olarak kabul edilir.
* **Filtreleme:** En az 5 beğenisi olan kullanıcılar ve en az 5 kez beğenilmiş filmler dahil edilir.
* **Train / Test Ayrımı:** Her kullanıcının beğenileri zamana göre sıralanır, son `%20`'si test seti olarak ayrılır.
* **Modeller:** Popülerlik (kıyas/baseline) ve Item-Based CF *(cosine benzerliği; komşu sayısı 10, 20, 50, 100; ana model 50)*.
* **Değerlendirme:** `K=10` için Precision, Recall, F1, NDCG ve coverage metrikleri hesaplanır.

---

## Sorun Giderme

* **`POSTGRES_PASSWORD bulunamadı`:** `.env` dosyasının proje kök klasöründe olduğundan emin olun.
* **`password authentication failed`:** Şifreyi değiştirdiyseniz `docker compose down -v` komutu ile veritabanını sıfırlayın ve kurulumu baştan yapın.
* **Port çakışması (`5433` ya da `8000`):** Bilgisayarınızda başka bir PostgreSQL ya da Uvicorn servisi çalışıyor olabilir. İlgili servisi kapatın ya da `docker-compose.yml` içindeki port numarasını değiştirin.
* **`ml-1m bulunamadı`:** `data/ml-1m/` klasöründe üç `.dat` dosyasının eksiksiz bulunduğunu kontrol edin.
* **Arayüzde `"API'ye ulaşılamıyor"` hatası:** `docker compose ps` komutu ile `recsys_api` konteynerinin çalıştığını doğrulayın.

---

## Lisans ve Kaynaklar

**Veri Seti:** Harper, F. M., & Konstan, J. A. (2015). *The MovieLens datasets: History and context.* ACM Transactions on Interactive Intelligent Systems. GroupLens Research tarafından yayımlanmıştır.
