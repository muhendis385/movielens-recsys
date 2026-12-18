# Kullanıcı Beğenisine Dayalı Film Öneri Sistemi

PostgreSQL veritabanı, Python tabanlı bir öneri modeli, FastAPI REST API ve tarayıcıda çalışan bir arayüzden oluşan uçtan uca bir film öneri sistemi. Veri kaynağı olarak **MovieLens 1M** veri setini kullanır. Model, kullanıcı puanlarından öğrendiği *item-based* işbirlikçi filtreleme (collaborative filtering) yöntemini uygular ve ürettiği önerileri doğrudan veritabanına yazar.

---

## Gereksinimler

* **Docker Desktop** (Windows, macOS veya Linux). *Kurulum sırasında Docker Desktop'ın açık olması gerekir.*
* **Git**
* **Python 3.12** *(Yalnızca Docker dışı yerel geliştirme için gerekir; standart kurulumda şart değildir.)*

> **Not:** Tüm Python paketleri Docker imajının içinde kurulur; bilgisayarınızda ayrıca bir Python ortamı kurmanız gerekmez.

---

## Veri Seti

> **Önemli:** Bu depo veri setini içermez. [GroupLens MovieLens 1M](https://grouplens.org/datasets/movielens/) sayfasından `ml-1m.zip` dosyasını indirin, çıkartın ve içindeki `ml-1m` klasörünü projenin `data/` dizinine yerleştirin.

Klasör yapısı şu şekilde olmalıdır:

```text
data/
└── ml-1m/
    ├── ratings.dat
    ├── movies.dat
    └── users.dat
```

---

## Kurulum (Bir Kez)

Bu bölüm veritabanını sıfırdan oluşturup verileri yükler. Adımları sırayla uygulayın.

### 1. Depoyu indirin

```bash
git clone https://github.com/muhendis385/movielens-recsys/
cd movielens-recsys
```

### 2. Ortam dosyasını oluşturun

**Windows (PowerShell):**
```powershell
copy .env.example .env
```

**macOS / Linux (Bash):**
```bash
cp .env.example .env
```

`.env` dosyasını açın ve `POSTGRES_PASSWORD=` satırındaki değeri kendi şifrenizle değiştirin. Basit tutun: yalnızca harf ve rakam kullanın; tırnak işareti, `$` ya da `#` kullanmayın. Bu şifre yalnızca kendi bilgisayarınızdaki veritabanı için geçerlidir. DBeaver'da ayrıca bir şey kurmanız gerekmez.

### 3. Veritabanını başlatın ve tabloları oluşturun

```bash
docker compose up -d db
docker compose ps
```

`recsys_db` satırının `healthy` olmasını bekleyin (birkaç saniye sürebilir).

**Tabloları oluşturun:**

Windows (PowerShell):
```powershell
Get-Content db/schema.sql | docker compose exec -T db psql -U recsys -d recsys
```

macOS / Linux (Bash):
```bash
docker compose exec -T db psql -U recsys -d recsys < db/schema.sql
```

**Tabloların oluştuğunu kontrol edin:**
```bash
docker compose exec db psql -U recsys -d recsys -c "\dt"
```

Yedi tablo görmelisiniz: `users`, `movies`, `genres`, `movie_genres`, `ratings`, `model_runs`, `recommendations`. Tablo görünmüyorsa şemayı yukarıdaki komutla yeniden uygulayın.

### 4. Verileri yükleyin

```bash
docker compose run --rm api python db/import_data.py
```

Her tablo için `"satır yüklendi"` mesajlarını ve sonunda `"Aktarım tamamlandı."` yazısını görmelisiniz (yaklaşık yarım dakika sürer).

### 5. İndeksleri ekleyin

**Windows (PowerShell):**
```powershell
Get-Content db/indexes.sql | docker compose exec -T db psql -U recsys -d recsys
```

**macOS / Linux (Bash):**
```bash
docker compose exec -T db psql -U recsys -d recsys < db/indexes.sql
```

### 6. Modeli eğitin ve sonuçları kaydedin

```bash
docker compose run --rm api python -m ml.pipeline
```

Sonunda beş modelin metrik tablosunu ve `"Değerlendirilen kullanıcı sayısı: 6034"` satırını görmelisiniz (birkaç dakika sürebilir).

### 7. API ve arayüzü başlatın

```bash
docker compose up -d --build api
```

Kurulum tamamlandı. Tarayıcıdan `http://localhost:8000` adresini açın.

---

## Çalıştırma (Sonraki Kullanımlar)

Kurulum bir kez yapıldıktan sonra veriler kalıcı olarak saklanır. Sistemi açmak için tek komut yeterlidir:

```bash
docker compose up -d
```

Tarayıcıda `http://localhost:8000` adresini açın.

* **Durdurmak için:**
  ```bash
  docker compose stop
  ```
* **Kod ya da arayüz değiştirdiyseniz yeniden derlemek için:**
  ```bash
  docker compose up -d --build api
  ```

> **Dikkat:** `docker compose down -v` komutu bu projenin veritabanını ve tüm model sonuçlarını siler. Bu komut yalnızca sıfırdan kurmak istediğinizde çalıştırılmalıdır. Çalıştırırsanız kurulumu **3. adımdan** itibaren tekrarlamanız gerekir.

---

## Veritabanına Bağlanma (İsteğe Bağlı)

Tabloları görsel olarak incelemek isterseniz **DBeaver** ya da **pgAdmin** kullanabilirsiniz. Bu bağlantı yalnızca görüntüleme içindir, kurulum için gerekmez:

* **Host:** `localhost`
* **Port:** `5433`
* **Veritabanı:** `recsys`
* **Kullanıcı:** `recsys`
* **Şifre:** `.env` dosyasındaki `POSTGRES_PASSWORD`

---

## Kullanılan Teknolojiler

| Katman | Teknoloji |
| :--- | :--- |
| **Veritabanı** | PostgreSQL 16 |
| **Konteyner** | Docker, Docker Compose |
| **ML ve Veri İşleme** | Python 3.12, pandas, NumPy, SciPy, scikit-learn |
| **Veritabanı Erişimi** | SQLAlchemy, psycopg |
| **API** | FastAPI, Uvicorn |
| **Arayüz** | HTML, CSS, JavaScript *(framework kullanılmadı)* |

---

## Proje Yapısı

```text
movielens-recsys/
├── api/
│   ├── __init__.py
│   ├── main.py                # FastAPI uç noktaları ve arayüz sunumu
│   └── measure.py             # API yanıt süresi ölçümü (raporlama için)
├── db/
│   ├── schema.sql             # Tablo ve kısıt tanımları
│   ├── import_data.py         # .dat dosyalarını veritabanına aktaran betik
│   ├── indexes.sql            # İndeksler (veri yüklemesinden sonra çalışır)
│   ├── queries.sql            # İndeks öncesi ve sonrası ölçüm sorguları
│   └── jsonb_experiment.sql   # Normalize tablo ile JSONB karşılaştırması
├── ml/
│   ├── __init__.py
│   ├── db.py                  # Veritabanı bağlantı yönetimi
│   ├── data.py                # Veri çekme, beğeni tanımı, filtreleme, train/test ayrımı
│   ├── models.py              # Popülerlik ve item-based CF modelleri, öneri üretimi
│   ├── evaluate.py            # Precision, Recall, F1, NDCG ve coverage
│   └── pipeline.py            # Ana akış: eğit, değerlendir, veritabanına yaz
├── web/
│   ├── index.html             # Kullanıcı arayüzü
│   ├── style.css              # Stil dosyası
│   └── app.js                 # İstemci tarafı mantığı
├── docs/                      # Kararlar, ölçümler, sonuçlar ve diyagramlar
├── Dockerfile
├── docker-compose.yml
├── requirements.txt
└── .env.example
```

---

## API Uç Noktaları

| Metot ve Yol | Açıklama |
| :--- | :--- |
| `GET /health` | Servis sağlık kontrolü |
| `GET /models` | Sonucu bulunan modellerin listesi |
| `GET /metrics` | Model değerlendirme metrikleri ve eğitim süreleri |
| `GET /recommendations/{user_id}?model=item_knn_50` | Kullanıcı için ilk 10 film önerisi |
| `GET /users/{user_id}/liked` | Kullanıcının beğendiği filmler |

Ayrıntılı istek ve yanıt örnekleri için `docs/api.md` dosyasına bakın.  
**Etkileşimli dokümantasyon (Swagger UI):** `http://localhost:8000/docs`

---

## Yöntem Özeti

* **Beğeni tanımı:** Puanı 4 veya 5 olan etkileşimler "beğendi" (`1`), diğerleri `0`.
* **Filtreleme:** En az 5 beğenisi olan kullanıcılar ve en az 5 kez beğenilmiş filmler modele dahil edilir.
* **Train/test ayrımı:** Her kullanıcının beğenileri zamana göre sıralanır; ilk %80 eğitim, son %20 test.
* **Modeller:** Popülerlik (kıyas noktası) ve *item-based* CF (cosine benzerliği, komşu sayısı 10, 20, 50, 100; ana model `item_knn_50`).
* **Değerlendirme:** $K=10$ için Precision, Recall, F1, NDCG ve coverage.

---

## Sorun Giderme

* **`relation "ratings" does not exist`:** Tablolar oluşmamış. Kurulum 3. adımındaki şema komutunu çalıştırın, ardından `\dt` ile kontrol edin.
* **`POSTGRES_PASSWORD` bulunamadı:** `.env` dosyasının proje kök dizininde olduğundan ve şifrenin tanımlı olduğundan emin olun.
* **`password authentication failed`:** Şifreyi kurulumdan sonra değiştirdiyseniz veritabanını sıfırlamanız gerekir. Bu işlem proje verilerinizi siler: `docker compose down -v` komutunu çalıştırın, ardından kurulumu 3. adımdan itibaren tekrarlayın.
* **Port çakışması (`5433` veya `8000`):** Bilgisayarınızda aynı portu kullanan başka bir PostgreSQL ya da Uvicorn süreci olabilir. Windows'ta `netstat -ano | findstr :8000` (macOS/Linux'ta `lsof -i :8000`) ile kontrol edip kapatın.
* **`ml-1m` dosyaları bulunamadı:** `data/ml-1m/` içinde `ratings.dat`, `movies.dat` ve `users.dat` dosyalarının olduğunu doğrulayın.
* **Arayüz `"API'ye ulaşılamıyor"` diyor:** `docker compose ps` ile `recsys_api` konteynerinin `Up` durumunda olduğunu kontrol edin.

---

## Kaynaklar

* **Veri seti:** Harper, F. M., & Konstan, J. A. (2015). *The MovieLens datasets: History and context.* ACM Transactions on Interactive Intelligent Systems, 5(4). GroupLens Research tarafından yayımlanmıştır.
