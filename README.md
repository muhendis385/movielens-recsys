# Kullanıcı Beğenisine Dayalı Film Öneri Sistemi

PostgreSQL veritabanı, Python tabanlı bir öneri modeli, FastAPI REST API ve tarayıcıda çalışan bir arayüzden oluşan uçtan uca bir film öneri sistemi. Veri kaynağı olarak **MovieLens 1M** veri setini kullanır. Model, kullanıcı puanlarından öğrendiği *item-based* işbirlikçi filtreleme (collaborative filtering) yöntemini uygular ve ürettiği önerileri doğrudan veritabanına yazar.

---

## Gereksinimler

* **Docker Desktop** (Windows, macOS veya Linux)
* **Git**
* **Python 3.12** *(yalnızca Docker dışı yerel geliştirme için gereklidir; standart kurulumda şart değildir)*

---

## Veri Seti

> **Önemli:** Bu depo veri setini içermez. [GroupLens MovieLens 1M](https://grouplens.org) sayfasından `ml-1m.zip` dosyasını indirip çıkartın ve içindeki `ml-1m` klasörünü projenin `data/` dizinine yerleştirin.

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

Bu bölüm, veritabanını sıfırdan oluşturup verileri yükler. Her adımı sırayla yapın.

### 1. Depoyu indirin
```bash
git clone https://github.com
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

`.env` dosyasını açın ve `POSTGRES_PASSWORD=` satırındaki değeri kendi şifrenizle değiştirin. Basit tutun: yalnızca harf ve rakam kullanın; tırnak işareti, `$` ya da `#` kullanmayın. Bu şifre yalnızca kendi bilgisayarınızdaki veritabanı için geçerlidir (DBeaver'da ayrıca bir şey kurmanız gerekmez).

### 3. Veritabanını başlatın ve tabloları oluşturun
Eski bir veritabanı kalmışsa önce sıfırlayın *(ilk kurulumda bu komut zararsızdır)*:
```bash
docker compose down -v
docker compose up -d db
```
`docker compose ps` komutunda `recsys_db` satırının **healthy** olmasını bekleyin *(birkaç saniye sürebilir)*.

Tabloları oluşturun:

**Windows (PowerShell):**
```powershell
Get-Content db/schema.sql | docker compose exec -T db psql -U recsys -d recsys
```

**macOS / Linux (Bash):**
```bash
docker compose exec -T db psql -U recsys -d recsys < db/schema.sql
```

Tabloların oluştuğunu kontrol edin:
```bash
docker compose exec db psql -U recsys -d recsys -c "\dt"
```
Yedi tablo görmelisiniz: `users`, `movies`, `genres`, `movie_genres`, `ratings`, `model_runs`, `recommendations`. Tablo görünmüyorsa **3. adımı** tekrarlayın ve hata mesajını not alın.

### 4. Verileri yükleyin
```bash
docker compose run --rm api python db/import_data.py
```
Her tablo için `"satır yüklendi"` mesajlarını ve sonunda `"Aktarım tamamlandı."` yazısını görmelisiniz *(yaklaşık yarım dakika sürer)*.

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
Sonunda beş modelin metrik tablosunu ve `"Değerlendirilen kullanıcı sayısı: 6034"` satırını görmelisiniz *(birkaç dakika sürebilir)*.

### 7. API ve arayüzü başlatın
```bash
docker compose up -d --build api
```
Kurulum tamamlandı. Tarayıcıdan `http://localhost:8000` adresini açabilirsiniz.

---

## Çalıştırma (Sonraki Kullanımlar)

Kurulum bir kez yapıldıktan sonra veriler kalıcı olarak saklanır. Sistemi açmak için tek komut yeterlidir:

```bash
docker compose up -d
```

Tarayıcıda `http://localhost:8000` adresini açın.

* **Sistemi durdurmak için:**
  ```bash
  docker compose stop
  ```

* **Kod ya da arayüz değiştirdiyseniz yeniden derlemek için:**
  ```bash
  docker compose up -d --build api
  ```

> **Dikkat:** `docker compose down -v` komutu veritabanını ve tüm sonuçları siler. Bu komutu çalıştırırsanız kurulumu baştan (**3. adımdan** itibaren) yapmanız gerekir.

---

## Veritabanına Bağlanma (İsteğe Bağlı)

Tabloları görsel olarak incelemek isterseniz **DBeaver** ya da **pgAdmin** kullanabilirsiniz *(bu bağlantı yalnızca görüntüleme içindir, kurulum için gerekmez)*:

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
| **ML ve Veri İşleme** | Python, pandas, NumPy, SciPy, scikit-learn |
| **Veritabanı Erişimi** | SQLAlchemy, psycopg |
| **API** | FastAPI, Uvicorn |
| **Arayüz** | HTML, CSS, JavaScript *(framework bağımsız)* |

---

## Proje Yapısı

```text
movielens-recsys/
├── api/
│   ├── main.py                # FastAPI uç noktaları ve arayüz sunumu
│   └── measure.py             # API yanıt süresi ölçümü (raporlama için)
├── db/
│   ├── schema.sql             # Tablo ve kısıt tanımları
│   ├── import_data.py         # .dat dosyalarını veritabanına aktaran betik
│   ├── indexes.sql            # Performans indeksleri (veri yüklemesi sonrası çalışır)
│   ├── queries.sql            # İndeks öncesi ve sonrası ölçüm sorguları
│   └── jsonb_experiment.sql   # Normalize tablo ile JSONB yapı karşılaştırması
├── ml/
│   ├── __init__.py
│   ├── db.py                  # Veritabanı bağlantı yönetimi
│   ├── data.py                  # Veri çekme, beğeni tanımı, filtreleme ve train/test ayrımı
│   ├── models.py              # Popülerlik ve item-based CF modelleri, öneri üretimi
│   ├── evaluate.py            # Precision, Recall, F1, NDCG ve coverage metrikleri
│   └── pipeline.py            # Ana akış: eğit, değerlendir ve veritabanına yaz
├── web/
│   ├── index.html             # Kullanıcı arayüzü
│   ├── style.css              # Stil dosyası
│   └── app.js                 # İstemci tarafı mantığı
├── docs/                      # Mimari kararlar, ölçümler, sonuçlar ve diyagramlar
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
| `GET /models` | Eğitilmiş ve sonucu bulunan modellerin listesi |
| `GET /metrics` | Model değerlendirme metrikleri ve eğitim süreleri |
| `GET /recommendations/{user_id}?model=item_knn_50` | Belirtilen kullanıcı için ilk 10 film önerisi |
| `GET /users/{user_id}/liked` | Belirtilen kullanıcının beğendiği filmler |

Ayrıntılı istek ve yanıt örnekleri için `docs/api.md` dosyasını inceleyebilirsiniz. Etkileşimli API dokümantasyonuna (Swagger UI) `http://localhost:8000/docs` adresinden ulaşabilirsiniz.

---

## Yöntem Özeti

* **Beğeni Tanımı:** Puanı `4` veya `5` olan etkileşimler pozitif/beğenildi (`1`), diğer puanlar (`1-3`) ise `0` olarak etiketlenir.
* **Filtreleme:** En az 5 beğenisi bulunan kullanıcılar ve en az 5 kez beğenilmiş filmler modelleme sürecine dahil edilir.
* **Train / Test Ayrımı:** Her kullanıcının etkileşimleri zaman damgasına göre sıralanır; ilk `%80` eğitim, son `%20` ise test seti olarak ayrılır.
* **Modeller:** Kıyaslama (baseline) için *Popülerlik* modeli; ana yaklaşım olarak *Item-Based CF* (cosine benzerliği; `10, 20, 50, 100` komşu sayıları; varsayılan ana model `item_knn_50`).
* **Değerlendirme:** `K=10` öneri listesi üzerinden Precision, Recall, F1-Skoru, NDCG ve katalog kapsama oranı (coverage) hesaplanır.

---

## Sorun Giderme

* **`POSTGRES_PASSWORD bulunamadı` hatası:** `.env` dosyasının proje kök dizininde oluşturulduğundan ve içinde şifre tanımlı olduğundan emin olun.
* **`password authentication failed` hatası:** İlk kurulumdan sonra `.env` içindeki şifreyi değiştirdiyseniz, eski veritabanı birimini (volume) temizlemek için `docker compose down -v` komutunu çalıştırıp kurulum adımlarını (**3. adımdan** itibaren) tekrarlayın.
* **Port çakışması (`5433` veya `8000`):** Bilgisayarınızda aynı portları kullanan başka bir PostgreSQL veya Uvicorn servisi çalışıyor olabilir. İlgili servisi durdurun ya da `docker-compose.yml` dosyasındaki port eşleştirmelerini güncelleyin.
* **`ml-1m bulunamadı` hatası:** `data/ml-1m/` dizini altında `ratings.dat`, `movies.dat` ve `users.dat` dosyalarının eksiksiz yer aldığını doğrulayın.
* **Arayüzde `"API'ye ulaşılamıyor"` uyarısı:** `docker compose ps` komutu ile `recsys_api` konteynerinin ayakta (`Up`) olduğunu kontrol edin.

---

## Lisans ve Kaynaklar

* **Veri Seti:** Harper, F. M., & Konstan, J. A. (2015). *The MovieLens datasets: History and context.* ACM Transactions on Interactive Intelligent Systems (TiiS). [GroupLens Research](https://grouplens.org) tarafından yayımlanmıştır.
