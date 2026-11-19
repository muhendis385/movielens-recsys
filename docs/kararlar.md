# Proje Kararları

## Veri Setim: MovieLens 1M
- Kaynak: GroupLens
- Neden: Kullanıcı-film etkileşimi içeriyor, öneri sistemi için yeterli bir veri seti. Aslında Retailrocket seçecektim fakat bu projede kullandığım veri setine göre daha ağır ve riskli olduğu için vazgeçtim.

## Veritabanı: PostgreSQL 16
- İlişkisel yapı, güçlü indeksleme, JSONB desteği.
- Türler için ilişkisel tablo ile JSONB karşılaştırması yapılacak.

## Backend/API: Python + FastAPI
- ML kodu da Python olduğu için tek dil, tek bağımlılık seti.
- Model eğitimi API dışında ayrı bir komutla çalışmış olacak; sonuçlar database'e yazılacak, API database'den verileri okuyacak.

## Etkileşim tanımı
- Puan >= 4 "beğendi" kabul edilecek (implicit feedback).
- Zaman bazlı train/test ayrımı yapılacak.

## Algoritmalar
- Baseline: popülerlik
- Ana model: item-based collaborative filtering (cosine similarity)

## Dağıtım
- Docker Compose, tek makine, çok container.

**Beğenme tanımı**: Puanı 4 veya 5 olan etkileşimler "beğendi" (1) sayılacak, matriste yalnızca bunlar olacak. Model "kullanıcı bunu beğenir mi?" sorusuna cevap arayacak (implicit feedback).

**Minimum eşik**: En az 5 beğenisi olan kullanıcılar ve en az 5 kez beğenilmiş filmler kalacak. Çok az veriyle öneri yapılamaz, bu seyrekliği de biraz azaltır.

**Zaman bazlı ayrım**: Her kullanıcının beğenilerini zamana göre sıralayıp son %20'sini teste ayıracağız. Rastgele ayrım geleceği bilmeden eğitip geçmişi tahmin ettirir, bu da sonuçları gerçekçi olmayan şekilde şişirir.

**Test filtresi**: Test setinde olup train'de hiç görülmemiş filmler (cold-start) çıkarılacak, çünkü collaborative filtering bu filmleri öneremez. Kaç satırın düştüğünü raporlayacağız.


## Modeller (Hafta 4)
- Baseline: popülerlik (train'de en çok beğenilen, kullanıcının görmediği filmler)
- Ana model: item-based CF, cosine similarity, n_neighbors=50 (test setine bakmadan, önceden seçildi)
- n_neighbors=20 ve 100 hassasiyet analizi için denendi; en iyiyi test sonucuna göre seçmedik.
- Öneri sayısı: K=10

## Değerlendirme (Hafta 5)
- K = 10
- Metrikler kullanıcı bazında hesaplanıp ortalaması alınır (macro average). Test setinde en az 1 beğenisi olan kullanıcılar dahil.
- Precision@10 = ilk 10 öneride isabet sayısı / 10
- Recall@10 = isabet sayısı / kullanıcının test setindeki beğeni sayısı
- F1@10 = kullanıcı bazlı F1'in ortalaması
- NDCG@10 = ikili ilgi ile; DCG = Σ rel_i / log2(i+1), i = 1..10; ideal sıralamaya (IDCG) bölünür
- Ana model n_neighbors=50 (Hafta 4'te önceden seçildi). 20 ve 100 hassasiyet analizi.
- En iyi modeli test sonucuna bakıp "ana model" ilan etmiyoruz, üç değeri de raporlıyoruz.

## Redis Kullanmama Kararı (Hafta 6)

API performans testlerinde endpoint'lerin medyan yanıt süreleri 8–14.8 ms, p95 değerleri ise 11.3–20.6 ms aralığında ölçülmüştür. Mevcut performans değerleri yeterince düşük olduğundan, bu aşamada Redis gibi ek bir caching katmanı kullanmaya ihtiyaç duyulmamıştır.

Redis entegrasyonu, mevcut performansın yetersiz kaldığı veya önbelleklemenin anlamlı bir iyileştirme sağlayacağı durumlarda yeniden değerlendirilebilir.