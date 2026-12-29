import pandas as pd
pd.set_option('display.width',200)
d=pd.read_csv('shop_sales.csv');x=d.drop_duplicates('order_id').copy()
x['v']=x.quantity*x.unit_price*x.currency.map({'KWD':1,'USD':.307,'SAR':.0818});x['net']=x.v.where(x.type=='sale',-x.v);x['m']=x.date.str[5:7]
s=x[x.type=='sale'];r=x[x.type=='return']
o=x[x.quantity==400].iloc[0];print(o.to_dict());adj=o.v*.99
print(1,len(x),len(s),len(r));print(2,x.net.sum(),x.net.sum()-adj, s.v.sum(),r.v.sum(), 'dups included',len(d))
pv=x.pivot_table(index='branch',columns='m',values='net',aggfunc='sum',margins=True);print(pv.round(3))
print(4,(pv.loc['All','10']/pv.loc['All','09']-1)*100)
nj=pv.loc['All']-pv.loc['Jahra'];print('ex jahra',(nj['10']/nj['09']-1)*100)
print(5,s.groupby('category').v.agg(['mean','count']).round(3))
c=s[(s.category=='Coffee')&(s.quantity<400)].v;print('coffee corrected',(c.sum()+o.v*.01)/(len(c)+1))
print(6,len(r)/len(s)*100)
on=x[x.branch=='Online'];print(7,on.net.sum(),on.groupby('currency').net.sum(),on[on.currency!='KWD'].net.sum()/on.net.sum()*100)
k=s.groupby('customer_id').m.nunique();print(8,(k==5).sum(),x.customer_id.nunique())
j=x[x.branch=='Jahra'];print('gaps',{b:[t for t in pd.date_range('2026-07-01','2026-11-30').strftime('%Y-%m-%d') if t not in set(g.date)] for b,g in x.groupby('branch')})
print(j.groupby('m').agg(n=('net','size'),net=('net','sum'),days=('date','nunique')).assign(pd=lambda q:q.net/q.days))
f=s[s.category=='Coffee'].pivot_table(index='branch',columns='m',values='v',aggfunc=['sum','count']);print(f.round(3))
q=s[s.category=='Coffee'].pivot_table(index='branch',columns='m',values='quantity',aggfunc='sum');print(q)
print(s[(s.branch=='Fahaheel')&(s.category=='Coffee')&(s.m=='08')&(s.quantity<400)].quantity.describe())
print(s[s.customer_id==o.customer_id][['date','branch','category','quantity']])
print(r[(r.customer_id==o.customer_id)])
# do returns look linked to sales
mm=r.merge(s,on=['customer_id','branch','category','quantity','unit_price']);print('linked',len(mm))
print(x.groupby('branch').net.sum())
