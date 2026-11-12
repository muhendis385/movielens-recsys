import numpy as np

def evaluate(top_items, test, k):
    """Kullanıcı bazında Precision/Recall/F1/NDCG hesaplar, ortalamasını döndürür."""
    discounts = 1.0 / np.log2(np.arange(2, k + 2)) # sıra 1..k için 1/log2(sıra+1)
    precisions, recalls, f1s, ndcgs = [], [], [], []
    
    '''Precision, Recall, F1 ve NDCG hesaplamaları
    
                
                Precision: kesinlik, hassasiyet
                Recall: geri çağırma, duyarlılık
                F1: Precision ve Recall'un harmonik ortalaması
                NDCG: Normalized Discounted Cumulative Gain, sıralama kalitesini ölçer
                
                Args: Precision = (top-k önerilenler arasında ilgili öğeler) / k
                      Recall = (top-k önerilenler arasında ilgili öğeler) / (ilgili öğelerin toplam sayısı)
                      F1 = 2 * (Precision * Recall) / (Precision + Recall)
                      NDCG = (1 / sum(1 / log2(i + 1))) * sum(rel(i) / log2(i + 1))
    
    '''
    
    for u in range(test.shape[0]): #test.shape[0] = kullanıcı sayısı (satır sayısı)
        ### relevant = ilgili öğeler (test setinde beğenilen öğeler)
        relevant = test.indices[test.indptr[u]:test.indptr[u + 1]] # kullanıcı u için test setindeki ilgili öğeler
        if len(relevant) == 0:
            continue # test setinde beğenisi olmayan kullanıcı değerlendirilemez
        
        hits = np.isin(top_items[u], relevant) # top-k önerilen öğeler ile ilgili öğeler karşılaştırılır
        n_hit = int(hits.sum()) # ilgili öğelerden kaç tanesi top-k önerilenler arasında
        
        
        precision = n_hit / k
        recall = n_hit / len(relevant)
        f1 = 2 * (precision * recall) / (precision + recall) if n_hit > 0 else 0.0
        
        dcg = float((hits * discounts).sum()) # DCG hesaplaması
        idcg = float((discounts[: min(k, len(relevant))]).sum()) # IDCG hesaplaması
        
        precisions.append(precision)
        recalls.append(recall)
        f1s.append(f1)
        ndcgs.append(dcg / idcg if idcg > 0 else 0.0) # NDCG hesaplaması (Divide-zero exception önlemi)
        
    return {
        
        'precision': float(np.mean(precisions)),
        'recall': float(np.mean(recalls)),
        'f1': float(np.mean(f1s)),
        'ndcg': float(np.mean(ndcgs)),
        'n_users': len(precisions),
    }

def coverage(top_items, n_items):
    """Filmlerin yüzde kaçı en az bir kullanıcıya önerildi? (çeşitlilik göstergesi)"""
    return len(np.unique(top_items)) / n_items

        