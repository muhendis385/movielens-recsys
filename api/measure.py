import random
import statistics
import time
import urllib.error
import urllib.request

BASE = "http://127.0.0.1:8000" # localhost yerine IP: Windows'te çözümleme gecikmesini önler.

def timed(path):
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(BASE + path) as r:
            r.read()
            
    except urllib.error.HTTPError:
        return None
    
    except urllib.error.HTTPError as e:
        print("Bağlantı hatası:", e)
        return None # 404 gibi yanıtlar ölçüme girmez
    except TimeoutError:
        print(f"Zaman aşımı: {path}")
        return None
    return (time.perf_counter() - t0) * 1000 # ms cinsinden ifade et.

def report(label, paths):
    '''
         p95 (95. yüzdelik dilim / 95th percentile), bir veri kümesindeki değerlerin küçükten büyüğe sıralandığında 
         %95'inin altında kaldığı eşik değerdir. 
         Özellikle yazılım performans ölçümlerinde (örneğin API yanıt sürelerinde) kullanılır; 
         çünkü ortalama (mean) değer, uç değerlerden (outliers) çok etkilenirken 
         p95, kullanıcıların %95'inin en fazla ne kadar beklediğini gösterir.
    '''
    
    timed(paths[0]) # ilk isteği ölçüme dahil etmiyoruz (boş olabilir), sistemi ısıtıyor.
    times = [t for t in (timed(p) for p in paths) if t is not None]
    times.sort()
    if not times:
        print(f"{label}: Başarılı ölçüm yok!")
        return
    p95 = times[int(len(times) * 0.95) - 1]
    
    """
        format of print:        Meanings                                    Output                        
           {label:28s}:         Metne 28 karakterlik alan ayırır.           Movie Recommendations
           n={len(times):3d}    Tam sayıyı 3 karakterlik alanda gösterir.   n=100 (100 başarılı ölçüm yapılmış)
           statistics.median    Ortanca süreyi hesaplar                     120.5 ms
           {p95:6.1f} ms        95. yüzdelik dilim değerini gösterir        245.8 ms
           
            General meanings: 
            100 başarılı ölçüm yapılmış. İsteklerin ortanca yanıt süresi 120.5 ms.
            İsteklerin yaklaşık %95'i 245.8 ms veya daha kısa sürede tamamlanmış.
    """
    print(f"{label:28s} n={len(times):3d} medyan={statistics.median(times):6.1f} ms p95={p95:6.1f} ms ")

if __name__ == "__main__" :
    random.seed(42)
    users = random.sample(range(1, 6041), 200)
    report("/metrics", ["/metrics"] * 50)
    report("/recommendations/{id}", [f"/recommendations/{u}" for u in users])
    report("/users/{id}/liked", [f"/users/{u}/liked" for u in users])