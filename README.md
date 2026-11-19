# movielens-recsys
PROJE BAŞLIĞI: Kullanıcı tercihlerinin analizi ve işbirlikçi filtreleme yöntemleriyle film öneri sistemi geliştirilmesi.

Projenin problem tanımı: Kullanıcılar binlerce film seçeneği arasında kendi zevklerine uygun film bulmakta zorlanmaktadır. Bu projenin amacı, MovieLens veri seti üzerindeki tarihsel kullanıcı puanlamalarını ve film türlerini analiz ederek, kullanıcıların gelecekte izleyebileceği filmlere vereceği puanları tahmin etmektir.




**ml/ dizininin test (geçici) ve kalıcı .py dosyaları hakkında**

***Kalıcı***
- ml/data.py : Veri hazırlama ile ilgili fonksiyonları ve sınıfları içerir.
- ml/db.py : PostgreSQL ile Python uygulamaları bağlantısı sağlanır.
- ml/evaluate.py : Modellerin sonucunu ölçen resmi başarı metrikleri yazıldı. (precision, recall, f1, ndcg)
- ml/pipeline.py : Bir modelin metriklerini ve önerilerini tek seferde (transaction) veritabanına kaydeder.
- ml/models.py : Projedeki öneri sistemini gerçekleştirmek için modeller (popularity, ItemKNN) ve öneri fonksiyonu oluşturuldu.

***Geçici***
- ml/explore_movielens.py
- ml/run_models.py
- ml/prepare_data.py

**API çalıştırma komutu**
# Windows, Linux, Mac vb.
- uvicorn api.main:app

