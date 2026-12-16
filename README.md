**Kullanıcı Beğenisine Dayalı Film Öneri Sistemi**

PostgreSQL veritabanı, Python tabanlı bir öneri modeli, FastAPI REST API ve tarayıcıda çalışan bir arayüzden oluşan uçtan uca bir film öneri sistemi. Veri kaynağı MovieLens 1M veri setidir. Model, kullanıcıların puanlarından öğrendiği item-based işbirlikçi filtreleme yöntemini kullanır ve sonuçlarını yine veritabanına yazar.

**Gereksinimler**
- Docker Desktop (Windows, macOS veya Linux)
- Git
- Python 3.12 (yalnızca Docker dışı geliştirme için, kurulum için gerekmez)
Veri Seti

**!!!**
Bu depo veri setini içermez. GroupLens MovieLens 1M sayfasından ml-1m.zip dosyasını indirip açın ve içindeki ml-1m klasörünü projenin data/ klasörüne koyun. 
***Link: https://grouplens.org/datasets/movielens/***

Sonuç şu şekilde olmalı:

- data/ml-1m/ratings.dat
- data/ml-1m/movies.dat
- data/ml-1m/users.dat

***Kurulum (bir kez)***
>_ powershell
git clone https://github.com/muhendis385/movielens-recsys
cd movielens-recsys
copy .env.example .env

.env dosyasındaki POSTGRES_PASSWORD değerini kendi şifrenizle değiştirin. Basit tutun: harf ve rakam, tırnak ya da $, # içermesin.

***Ardından sırayla çalıştırın:***

>_ powershell
docker compose up -d db
docker compose run --rm api python db/import_data.py
Get-Content db/indexes.sql | docker compose exec -T db psql -U recsys -d recsys
docker compose run --rm api python -m ml.pipeline
docker compose up -d --build api

Import ve pipeline birkaç dakika sürebilir.

**Çalıştırma**

***Kurulumdan sonra:***

>_ powershell
docker compose up -d

Tarayıcıda http://localhost:8000 adresini açın. Arayüz ve API aynı adresten çalışır.

***Durdurmak için:***

>_ powershell
docker compose stop

**Veritabanını ve tüm sonuçları silmek için (yeniden kurulum gerektirir):**

>_ powershell
docker compose down -v

**Kullanılan Teknolojiler**
- Veritabanı: PostgreSQL 16
- Konteyner:	Docker, Docker Compose
- ML ve veri işleme	Python, pandas, NumPy, SciPy, scikit-learn
- Veritabanı erişimi	SQLAlchemy, psycopg
- API: FastAPI, Uvicorn
- Arayüz: HTML, CSS, JavaScript (framework yok)

**Proje Yapısı**
movielens-recsys/
├── api/
│   ├── main.py          FastAPI uç noktaları ve arayüzün sunumu
│   └── measure.py       API yanıt süresi ölçümü (rapor için)
├── db/
│   ├── schema.sql       Tablo ve kısıt tanımları
│   ├── import_data.py   .dat dosyalarını veritabanına bir kez yükler
│   ├── indexes.sql      İndeksler (veri yüklendikten sonra çalışır)
│   ├── queries.sql      İndeks öncesi/sonrası ölçüm sorguları
│   └── jsonb_experiment.sql   Normalize tablo ile JSONB karşılaştırması
├── ml/
│   ├── __init__.py
│   ├── db.py            Veritabanı bağlantısı
│   ├── data.py          Veri çekme, beğeni tanımı, filtreleme, train/test ayrımı
│   ├── models.py        Popülerlik ve item-based CF modelleri, öneri üretimi
│   ├── evaluate.py      Precision, Recall, F1, NDCG, coverage
│   ├── pipeline.py      Ana akış: eğit, değerlendir, veritabanına yaz
├── web/
│   ├── index.html       Arayüz
│   ├── style.css
│   └── app.js
├── docs/                Kararlar, ölçümler, sonuçlar, diyagramlar
├── Dockerfile
├── docker-compose.yml
├── requirements.txt
└── .env.example

***API Uç Noktaları***
GET /health	Sağlık kontrolü
GET /models	Sonuçları olan modeller
GET /metrics	Model metrikleri ve eğitim süreleri
GET /recommendations/{user_id}?model=item_knn_50	Kullanıcının ilk 10 önerisi
GET /users/{user_id}/liked	Kullanıcının beğendiği filmler

Ayrıntılı örnekler için docs/api.md dosyasına bakın. Etkileşimli dokümantasyon: http://localhost:8000/docs

**Yöntem Özeti**
*Beğeni*: Puanı 4 veya 5 olan etkileşimler "beğendi" (1), diğerleri 0.
*Filtreleme*: En az 5 beğenisi olan kullanıcılar ve en az 5 kez beğenilmiş filmler.
*Train/test*: Her kullanıcının beğenileri zamana göre sıralanır, son %20'si test.
*Modeller*: Popülerlik (kıyas) ve item-based CF (cosine benzerliği, komşu sayısı 10/20/50/100, ana model 50).
*Değerlendirme*: K=10 için Precision, Recall, F1, NDCG ve coverage.

---------------
| Sorun Giderme |
---------------
***POSTGRES_PASSWORD bulunamadı***: .env dosyasının proje kök klasöründe olduğundan emin olun.
***password authentication failed***: Şifreyi değiştirdiyseniz docker compose down -v ile veritabanını sıfırlayın ve kurulumu baştan yapın.
***Port çakışması (5433 ya da 8000)***: Bilgisayarınızda başka bir PostgreSQL ya da uvicorn çalışıyor olabilir. Kapatın ya da docker-compose.yml içindeki port numarasını değiştirin.
***ml-1m bulunamadı***: data/ml-1m/ klasöründe üç .dat dosyasının olduğunu kontrol edin.
***Arayüz "API'ye ulaşılamıyor"***: docker compose ps ile recsys_api container'ının çalıştığını doğrulayın.


**Lisans ve Kaynaklar**
***Veri seti:*** Harper, F. M., & Konstan, J. A. (2015). The MovieLens datasets: History and context. ACM Transactions on Interactive Intelligent Systems. GroupLens Research tarafından yayımlanmıştır.